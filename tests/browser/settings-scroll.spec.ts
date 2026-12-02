import { openSettings, chooseCliTool } from "./helpers";
import { expect, test } from "@playwright/test";
import {
  openModelChannel,
  importGalleryImages,
  openConversationOptions,
  openWorkspace,
  openSettingsSection,
  selectSettingsSection,
  showSettingsCategories,
} from "./helpers";

test("窄屏设置分类逐行展示，并保留触屏命中区", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await openSettings(page);
  const nav = await showSettingsCategories(page);
  await expect(nav).toBeVisible();
  await expect(
    nav.getByRole("button", { name: "通用设置", exact: true }),
  ).toBeVisible();
  await expect(
    nav.getByRole("button", { name: "个人资料", exact: true }),
  ).toBeVisible();
  // The opening animation moves all three together; compare one frame.
  const { general, account, bar } = await nav.evaluate((el) => {
    const box = (label: string) => {
      const button = [...el.querySelectorAll("button")].find(
        (button) => button.textContent?.trim() === label,
      );
      if (!button) throw new Error(`Missing settings category: ${label}`);
      return button.getBoundingClientRect().toJSON();
    };
    return {
      general: box("通用设置"),
      account: box("个人资料"),
      bar: el.getBoundingClientRect().toJSON(),
    };
  });
  expect(account.y).toBeGreaterThanOrEqual(general.y + general.height);
  expect(Math.abs(general.x - account.x)).toBeLessThanOrEqual(2);
  expect(general.height).toBe(40);
  expect(account.height).toBe(40);
  expect(account.y).toBeGreaterThanOrEqual(bar.y);
  expect(account.y + account.height).toBeLessThanOrEqual(
    bar.y + bar.height + 1,
  );
});

test("扩展管理按钮均可用键盘打开对应详情", async ({ page }) => {
  await page.goto("/");
  await openSettingsSection(page, "扩展与工具");
  for (const [name, heading] of [
    ["管理插件", "已安装插件"],
    ["配置 MCP 连接", "MCP 服务"],
  ]) {
    const entry = page.getByRole("button", { name, exact: true });
    await entry.focus();
    await entry.press("Enter");
    await expect(
      page.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "返回扩展管理" }).click();
  }
});

test("手机扩展管理按钮保留触屏命中区", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await openSettingsSection(page, "扩展与工具");
  for (const name of ["管理技能", "管理插件", "配置 MCP 连接"]) {
    const entry = page.getByRole("button", { name, exact: true });
    const box = (await entry.boundingBox())!;
    const hit = await entry.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const x = box.left + box.width / 2,
        y = box.top + box.height / 2;
      return [
        [21, 0],
        [-21, 0],
        [0, 21],
        [0, -21],
      ].every(([dx, dy]) =>
        el.contains(document.elementFromPoint(x + dx, y + dy)),
      );
    });
    expect(hit, name).toBe(true);
    expect(box.height).toBeGreaterThanOrEqual(32);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }
});

test("Skill 与 MCP 入口归一到扩展，Agent 连接属于模型接入", async ({
  page,
}) => {
  async function expectExtensionDetail(heading: string) {
    const dialog = page.getByRole("region", { name: "设置" });
    const nav = dialog.getByRole("navigation", { name: "设置分类" });
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(
      nav.getByRole("button", { name: "扩展与工具", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      dialog.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
  }

  await page.goto("/");
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  await page.getByRole("tab", { name: "插件", exact: true }).click();
  await page.getByRole("button", { name: "查看插件连接", exact: true }).click();
  await page.getByRole("button", { name: "连接设置", exact: true }).click();
  await expectExtensionDetail("MCP 服务");

  // Canvas plugin management keeps the legacy settings/plugins route.
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await expect(page.getByRole("region", { name: "无限画布" })).toBeVisible();
  await page
    .locator(".conversation-panel")
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  await page
    .getByRole("menu", { name: "扩展" })
    .getByRole("tab", { name: "MCP", exact: true })
    .click();
  await page
    .getByRole("menu", { name: "扩展" })
    .getByRole("menuitem", { name: "管理画布插件" })
    .click();
  await expectExtensionDetail("已安装插件");

  // The Agent panel opens model access rather than specialist task roles.
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await openConversationOptions(page);
  await page.getByLabel("执行方式", { exact: true }).selectOption("codex");
  await openConversationOptions(page);
  await page.getByRole("button", { name: "连接设置", exact: true }).click();
  const models = page
    .getByRole("navigation", { name: "设置分类" })
    .getByRole("button", { name: "模型接入", exact: true });
  await expect(models).toHaveAttribute("aria-current", "page");
  await openModelChannel(page, "CLI 直连");
  await chooseCliTool(page, "Codex CLI");
  await expect(
    page.locator(".settings-agent-card").filter({ hasText: "Codex 主 Agent" }),
  ).toBeVisible();
});

for (const viewport of [
  { width: 779, height: 643 },
  { width: 390, height: 844 },
]) {
  test(`隐藏滚动条后设置仍可滚轮、键盘滚动并访问全部分类 ${viewport.width}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await openSettings(page);
    const dialog = page.getByRole("region", { name: "设置" });
    const content = dialog.locator(".settings-content");
    await selectSettingsSection(page, "通用设置");
    await dialog
      .getByRole("heading", { name: "桌面与系统", exact: true })
      .click();
    await expect(content).toHaveCSS("scrollbar-width", "none");
    await content.hover();
    await Promise.all([
      content.evaluate(
        (el) =>
          new Promise<void>((resolve) =>
            el.addEventListener("scrollend", () => resolve(), { once: true }),
          ),
      ),
      page.mouse.wheel(0, 450),
    ]);
    await expect
      .poll(() => content.evaluate((el) => el.scrollTop))
      .toBeGreaterThan(0);
    await content.focus();
    await page.keyboard.press("Home");
    await expect.poll(() => content.evaluate((el) => el.scrollTop)).toBe(0);
    await page.keyboard.press("End");
    await expect
      .poll(() => content.evaluate((el) => el.scrollTop))
      .toBeGreaterThan(0);
    // Categories are a separate phone level; return before keyboard navigation.
    await showSettingsCategories(page);
    const updates = dialog.getByRole("button", {
      name: "软件更新",
      exact: true,
    });
    await updates.focus();
    await expect(updates).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(dialog.locator(".settings-content h2")).toHaveText("软件更新");
    await expect(dialog.getByRole("textbox")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: /^(打开设置|设置)$/ }),
    ).toBeFocused();
  });
}

test("手机设置分类可纵向滚动，详情返回当前分类", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 480 });
  await page.goto("/");
  await openSettings(page);
  const dialog = page.getByRole("region", { name: "设置" });
  const nav = await showSettingsCategories(page);
  const sidebar = dialog.locator(".settings-sidebar");
  await expect(dialog.locator(".settings-panel")).toBeVisible();
  await expect(sidebar).toBeVisible();
  await expect(dialog.locator(".settings-content")).toBeHidden();
  expect(await sidebar.evaluate((el) => el.scrollHeight)).toBeGreaterThan(
    await sidebar.evaluate((el) => el.clientHeight),
  );
  expect(
    await sidebar.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await sidebar.hover();
  await page.mouse.wheel(0, 600);
  await expect
    .poll(() => sidebar.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  const updates = nav.getByRole("button", { name: "安全与隐私", exact: true });
  await updates.click();
  await expect(dialog.locator(".settings-content h2")).toHaveText("安全与隐私");
  await expect(sidebar).toBeHidden();
  await showSettingsCategories(page);
  await expect(updates).toHaveAttribute("aria-current", "page");
  await expect(updates).toBeFocused();
  await expect(updates).toBeInViewport();
});

test("资产列表隐藏滚动条后仍可滚动，浮岛设置作用于整个工作区", async ({
  page,
}) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "资源管理", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "打开完整资产管理" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 1920, height: 480 });
  const assetPanel = page.getByTestId("asset-panel");
  await assetPanel.getByRole("button", { name: "打开完整资产管理" }).click();
  await assetPanel
    .getByRole("button", { name: "全部资产", exact: true })
    .click();
  await importGalleryImages(assetPanel, 16);
  const assets = page.locator(".asset-content");
  await expect(assets).toHaveCSS("scrollbar-width", "none");
  await assets.hover();
  await page.mouse.wheel(0, 500);
  await expect
    .poll(() => assets.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await openSettings(page);
  await page.getByRole("button", { name: "创作偏好", exact: true }).click();
  const workspace = page.locator(".workspace-content");
  const floatingRadius = await workspace.evaluate(
    (el) => getComputedStyle(el).borderRadius,
  );
  await page.getByRole("switch", { name: "浮岛布局" }).click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-floating-layout",
    "false",
  );
  await expect(workspace).toHaveCSS("border-radius", "12px");
  await page.getByRole("switch", { name: "浮岛布局" }).click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-floating-layout",
    "true",
  );
  await expect(workspace).toHaveCSS("border-radius", floatingRadius);
});
