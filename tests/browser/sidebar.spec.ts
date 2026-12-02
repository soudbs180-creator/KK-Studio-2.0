import { touchTest, openConversationOptions } from "./helpers";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { seedSidebarFixture } from "./sidebar-fixture";

async function openWorkspace(page: Page): Promise<void> {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await expect(page.getByRole("region", { name: "无限画布" })).toBeVisible();
}

test("Pen72px收起侧栏、44×44导航与保留的搜索入口，搜索关闭回焦", async ({
  page,
}) => {
  await page.goto("/");
  const sidebar = page.getByRole("complementary", { name: "工作台侧栏" });
  await expect(
    page.getByRole("button", { name: "展开侧边栏", exact: true }),
  ).toHaveAttribute("aria-expanded", "false");
  await expect(sidebar).toHaveCSS("width", "72px");
  expect(await sidebar.boundingBox()).toMatchObject({ x: 0, width: 72 });
  const rows = await sidebar.locator(".primary-nav button").all();
  expect(rows).toHaveLength(4);
  await expect
    .poll(async () => Math.round((await rows[0].boundingBox())?.height ?? -1))
    .toBe(44);
  for (const row of rows) {
    const box = (await row.boundingBox())!;
    expect(Math.round(box.x)).toBe(14);
    expect(Math.round(box.width)).toBe(44);
    expect(Math.round(box.height)).toBe(44);
  }
  const search = sidebar.getByRole("button", { name: "搜索", exact: true });
  const searchBox = (await search.boundingBox())!;
  expect(Math.round(searchBox.width)).toBe(44);
  expect(Math.round(searchBox.height)).toBe(44);
  const footer = sidebar.locator(".account-row");
  const footerBox = (await footer.boundingBox())!;
  expect(Math.round(footerBox.height)).toBe(148);
  const railBox = (await sidebar.boundingBox())!;
  expect(Math.round(footerBox.y + footerBox.height)).toBe(
    Math.round(railBox.y + railBox.height) - 16,
  );
  const footerRows = await footer.locator("button").all();
  expect(footerRows).toHaveLength(3);
  for (const [index, row] of footerRows.entries()) {
    const box = (await row.boundingBox())!;
    expect(Math.round(box.x)).toBe(14);
    expect(Math.round(box.y - footerBox.y)).toBe(index * 52);
    expect(Math.round(box.width)).toBe(44);
    expect(Math.round(box.height)).toBe(44);
  }
  await expect(footerRows[0]).toHaveClass(/sidebar-search/);
  await expect(footerRows[1]).toHaveClass(/sidebar-account/);
  await expect(footerRows[2]).toHaveClass(/sidebar-settings/);
  await search.click();
  const dialog = page.getByTestId("catalog-panel");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("搜索内容").fill("不匹配的搜索文本");
  await page.keyboard.press("Escape");
  await expect(search).toBeFocused();
  await page.keyboard.press("Control+k");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).toBeFocused();
  const assetsNav = sidebar.locator(".primary-nav").getByRole("button", {
    name: "资产库",
    exact: true,
  });
  await assetsNav.click();
  await expect(assetsNav).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("asset-panel")).toBeVisible();
  await page.getByRole("button", { name: "关闭资产管理", exact: true }).click();
  await expect(page.getByTestId("asset-panel")).toHaveCount(0);
});

test("平板侧栏展开向右扩展并推动工作区，只由开关切换", async ({ page }) => {
  await page.setViewportSize({ width: 1067, height: 912 });
  await page.goto("/");
  const sidebar = page.getByRole("complementary", { name: "工作台侧栏" });
  const toggle = page.getByRole("button", { name: "展开侧边栏", exact: true });
  await toggle.click();
  await expect(sidebar).toHaveCSS("width", "220px");
  await expect(page.locator(".workspace")).toHaveCSS("margin-left", "220px");
  await expect(
    sidebar.locator(".sidebar-toggle .sidebar-icon"),
  ).toHaveAttribute("data-icon", "panel-left-close");
  await expect(sidebar.locator(".resize-handle")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "收起侧边栏", exact: true }),
  ).toHaveCSS("height", "44px");
  await page.getByRole("button", { name: "收起侧边栏", exact: true }).click();
  await expect(sidebar).toHaveCSS("width", "72px");
  await expect(page.locator(".workspace")).toHaveCSS("margin-left", "0px");
  await expect(
    sidebar.locator(".sidebar-toggle .sidebar-icon"),
  ).toHaveAttribute("data-icon", "panel-left-open");
});

test("窄窗展开侧栏搜索单次 Escape 关闭并回焦，快捷键保持展开", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1067, height: 912 });
  await page.goto("/");
  const sidebar = page.locator(".sidebar");
  const toggle = sidebar.locator(".sidebar-toggle");
  await toggle.click();
  const search = sidebar.locator(".sidebar-search");
  const panel = page.getByTestId("catalog-panel");
  for (const origin of [search, toggle]) {
    if (origin === search) await search.click();
    else {
      await toggle.focus();
      await page.keyboard.press("Control+k");
    }
    await expect(panel).toBeVisible();
    await panel.getByLabel("搜索内容").fill("回焦核验");
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(origin).toBeFocused();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  }
  const account = sidebar.locator(".sidebar-account");
  await account.click();
  const popup = sidebar.locator(".account-popup");
  await expect(popup).toBeVisible();
  const menuItem = popup.getByRole("button", {
    name: "个人主页",
    exact: true,
  });
  await menuItem.focus();
  for (const ignored of ["composing", "prevented"]) {
    await menuItem.evaluate((element, reason) => {
      const event = new KeyboardEvent("keydown", {
        key: "k",
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
        isComposing: reason === "composing",
      });
      if (reason === "prevented") event.preventDefault();
      element.dispatchEvent(event);
    }, ignored);
    await expect(menuItem).toBeFocused();
    await expect(popup).toBeVisible();
    await expect(panel).toHaveCount(0);
  }
  await page.keyboard.press("Control+k");
  await expect(panel).toBeVisible();
  await expect(popup).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(account).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
});

test("四视口保留搜索、账号和设置命中，手机端使用固定顶栏操作", async ({
  page,
}) => {
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [768, 1024],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await openWorkspace(page);
    const sidebar = page.locator(".sidebar");
    if (
      width > 1200 &&
      (await sidebar
        .locator(".sidebar-toggle")
        .getAttribute("aria-expanded")) === "true"
    )
      await page
        .getByRole("button", { name: "收起侧边栏", exact: true })
        .click();
    const toggle = sidebar.locator(".sidebar-toggle");
    if (width < 768) {
      await expect(toggle).toHaveCSS("display", "none");
    } else {
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
    }
    const search =
      width < 768
        ? page.getByRole("button", { name: "搜索", exact: true })
        : sidebar.getByRole("button", { name: "搜索", exact: true });
    const settings =
      width < 768
        ? page.locator(".mobile-settings")
        : sidebar.getByRole("button", { name: "打开设置", exact: true });
    for (const button of [
      search,
      sidebar.getByRole("button", { name: /，本地登录$/ }),
      settings,
    ]) {
      const hit = await button.evaluate((el) => {
        const b = el.getBoundingClientRect();
        return el.contains(
          document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2),
        );
      });
      expect(hit, `${width} ${await button.getAttribute("aria-label")}`).toBe(
        true,
      );
    }
    const account = sidebar.getByRole("button", {
      name: /，本地登录$/,
    });
    await account.click();
    await expect(sidebar.locator(".account-popup")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(account).toBeFocused();
    const settingsBounds = (await settings.boundingBox())!;
    if (width > 800) expect(settingsBounds.x).toBeLessThan(61);
    const toolbarBounds = (await page
      .locator(".canvas-toolbar")
      .boundingBox())!;
    expect(
      Math.min(
        settingsBounds.x + settingsBounds.width,
        toolbarBounds.x + toolbarBounds.width,
      ) > Math.max(settingsBounds.x, toolbarBounds.x) &&
        Math.min(
          settingsBounds.y + settingsBounds.height,
          toolbarBounds.y + toolbarBounds.height,
        ) > Math.max(settingsBounds.y, toolbarBounds.y),
      `${width} settings must not cover canvas tools`,
    ).toBe(false);
    await settings.click();
    await expect(page.getByRole("region", { name: "设置" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(settings).toBeFocused();
    if (width >= 768) {
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect(sidebar.locator(".nav-label").first()).toBeVisible();
    }
    await sidebar.getByRole("button", { name: "项目库", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "项目库", exact: true }),
    ).toBeVisible();
    if (width <= 1200 && width >= 768) {
      // Navigation closes a compact drawer; Escape still closes an open one.
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await toggle.click();
      await page.keyboard.press("Escape");
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(toggle).toBeFocused();
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("个人信息弹层提供可读的账户信息和可用的更新入口", async ({ page }) => {
  await page.goto("/");
  const account = page.getByRole("button", { name: /，本地登录$/ });
  await account.click();
  const popup = page.locator(".account-popup");
  await expect(popup).toBeVisible();
  await popup.evaluate(async (element) => {
    await Promise.all(
      element.getAnimations().map((animation) => animation.finished),
    );
  });
  const bounds = await popup.boundingBox();
  expect(bounds?.width).toBe(320);
  expect(bounds!.height).toBeGreaterThan(230);
  expect(bounds!.height).toBeLessThan(page.viewportSize()!.height);
  await expect(popup.locator(".account-identity strong")).toHaveCSS(
    "font-size",
    "16px",
  );
  await expect(popup.locator(".account-popup-actions button")).toHaveCount(2);
  await expect(
    popup.getByRole("button", { name: "个人主页", exact: true }),
  ).toBeEnabled();
  await expect(
    popup.getByRole("button", { name: "退出登录", exact: true }),
  ).toBeDisabled();
  await expect(popup).not.toContainText("308311652306456581");
  await expect(
    popup.getByRole("button", { name: "打开主题设置" }),
  ).toBeVisible();
  const updateButton = popup.getByRole("button", { name: "查看" });
  await expect(updateButton).toBeEnabled();
  await updateButton.click();
  await expect(page.getByRole("heading", { name: "软件更新" })).toBeVisible();
});

test("短窗目录保留可点击高度、完整菜单和独立滚动", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 480 });
  await seedSidebarFixture(page, true);
  await page.goto("/");
  const sidebar = page.locator(".sidebar");
  await sidebar.locator(".sidebar-toggle").click();
  await expect(sidebar).toHaveCSS("width", "292px");
  const groups = sidebar.locator(".project-groups");
  await expect
    .poll(() => groups.evaluate((element) => element.clientHeight))
    .toBeGreaterThanOrEqual(44);
  const footer = sidebar.locator(".account-row");
  const footerBefore = (await footer.boundingBox())!;
  const trigger = groups.getByRole("button", {
    name: "项目显示与排序",
    exact: true,
  });
  await trigger.click();
  const menu = sidebar.getByRole("menu", { name: "项目显示与排序" });
  await expect(menu).toBeVisible();
  const lastMenuItem = menu.getByRole("menuitemcheckbox");
  await lastMenuItem.scrollIntoViewIfNeeded();
  await expect(lastMenuItem).toBeInViewport();
  expect(
    (await menu.boundingBox())!.y + (await menu.boundingBox())!.height,
  ).toBeLessThanOrEqual(footerBefore.y);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  const lastProject = groups.locator(".project-link:visible").last();
  await lastProject.scrollIntoViewIfNeeded();
  await expect(lastProject).toBeInViewport();
  expect((await footer.boundingBox())!.y).toBe(footerBefore.y);
  for (const row of await footer.locator("button").all()) {
    expect(
      await row.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return element.contains(
          document.elementFromPoint(
            box.x + box.width / 2,
            box.y + box.height / 2,
          ),
        );
      }),
    ).toBe(true);
  }
});

test("短窗账号菜单保留顶部内容和滚动后的更新入口", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 500 });
  await page.goto("/");
  const account = page.locator(".sidebar-account");
  await account.click();
  const popup = page.locator(".account-popup");
  await expect(popup).toBeVisible();
  await popup.evaluate(async (element) => {
    await Promise.all(
      element.getAnimations().map((animation) => animation.finished),
    );
  });
  await expect(popup.locator(".account-identity")).toBeInViewport();
  const bounds = (await popup.boundingBox())!;
  const topbar = (await page.locator(".topbar").boundingBox())!;
  const trigger = (await account.boundingBox())!;
  expect(bounds.y).toBeGreaterThanOrEqual(topbar.y + topbar.height);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(trigger.y - 8);
  const update = popup.getByRole("button", { name: "查看", exact: true });
  await update.scrollIntoViewIfNeeded();
  await expect(update).toBeInViewport();
  await update.click();
  await expect(page.getByRole("heading", { name: "软件更新" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();
});

touchTest(
  "侧栏快速切换后手机搜索承接焦点，减弱动态无残留动画",
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const toggle = page.locator(".sidebar-toggle");
    for (let i = 0; i < 4; i++) await toggle.click();
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    const search = page.getByRole("button", { name: "搜索", exact: true });
    await search.focus();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(
      page.getByRole("button", { name: "搜索", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("catalog-panel")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "搜索", exact: true }),
    ).toBeFocused();
    expect(
      await page
        .locator(".sidebar")
        .evaluate((el) => el.getAnimations({ subtree: true }).length),
    ).toBe(0);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  },
);

test("手机端搜索弹窗不依赖侧栏展开", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.locator(".sidebar-toggle");
  await expect(toggle).toHaveCSS("display", "none");
  const search = page.getByRole("button", { name: "搜索", exact: true });
  await search.click();
  await page.getByTestId("catalog-panel").getByLabel("搜索内容").fill("测试");
  await page.keyboard.press("Escape");
  await expect(search).toBeFocused();
  await page.mouse.click(375, 470);
  await expect(page.getByTestId("catalog-panel")).toHaveCount(0);
});

touchTest(
  "手机对话入口建立独立项目，未连接时保留草稿并提供配置入口",
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "项目库", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "对话", exact: true }).click();
    await expect(page.locator(".workspace-content")).toBeVisible();
    await expect(page.locator(".conversation-panel")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "对话", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".project-save-state")).toContainText("已保存");
    await expect(page.getByLabel("执行方式", { exact: true })).toHaveValue(
      "codex",
    );
    await expect(
      page.getByRole("button", { name: "模型", exact: true }),
    ).toContainText("Codex 账号默认");
    const input = page.getByLabel("对话内容", { exact: true });
    await input.fill("手机端聊天入口测试");
    await openConversationOptions(page);
    await expect(
      page.getByText("Codex 主 Agent · 未连接", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("连接 Codex");
    await expect(input).toHaveValue("手机端聊天入口测试");
    await openConversationOptions(page);
    await page.getByRole("button", { name: "连接设置", exact: true }).click();
    await expect(
      page.getByRole("region", { name: "设置", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "返回工作区", exact: true }).click();
    await expect(input).toHaveValue("手机端聊天入口测试");
    await openConversationOptions(page);
    await page.getByLabel("执行方式").selectOption("direct");
    await input.fill("未配置 API 的草稿");
    await expect(
      page.getByRole("button", { name: "发送消息", exact: true }),
    ).toBeDisabled();
    await expect(page.locator(".chat-status")).toContainText("配置模型服务");
    await page
      .getByRole("button", { name: "前往模型设置", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "连接 AI 提供商", exact: true }),
    ).toBeVisible();
  },
);

test("断点隐藏分组时恢复到用户，手机端保留顶栏操作", async ({ page }) => {
  await seedSidebarFixture(page);
  await page.locator(".project-link").first().focus();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("button", { name: /，本地登录$/ })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "搜索", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "切换项目", exact: true }),
  ).toBeVisible();
});

test("粗指针侧栏44px命中区不重叠，搜索、设置可触控", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto("/");
  const controls = await page.evaluate(() => {
    const names = [
      ".mobile-search",
      ".mobile-project-switch",
      ".sidebar-account",
      ".mobile-settings",
      ...Array.from(
        { length: 4 },
        (_, index) => `.primary-nav button:nth-child(${index + 1})`,
      ),
    ];
    return names.map((name) => {
      const button = document.querySelector<HTMLElement>(name)!;
      const rect = button.getBoundingClientRect();
      const pseudo = getComputedStyle(button, "::before");
      const width = Math.max(rect.width, parseFloat(pseudo.width) || 0);
      const height = Math.max(rect.height, parseFloat(pseudo.height) || 0);
      return {
        name,
        width,
        height,
        x: rect.x + rect.width / 2 - width / 2,
        y: rect.y + rect.height / 2 - height / 2,
      };
    });
  });
  for (const [index, a] of controls.entries()) {
    expect(a.width).toBeGreaterThanOrEqual(44);
    expect(a.height).toBeGreaterThanOrEqual(44);
    for (const b of controls.slice(index + 1)) {
      expect(
        Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) &&
          Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y),
      ).toBe(false);
    }
  }
  await page.getByRole("button", { name: "搜索", exact: true }).tap();
  await expect(page.getByTestId("catalog-panel")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "打开设置", exact: true }).tap();
  await expect(page.getByRole("region", { name: "设置" })).toBeVisible();
  await context.close();
});
