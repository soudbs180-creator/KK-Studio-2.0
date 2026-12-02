import { expect, test, type Page } from "@playwright/test";
import { openWorkspace } from "./helpers";

test("workspace task control matches Pen padding and the redundant project directory entry is absent", async ({
  page,
}) => {
  await openWorkspace(page);
  await expect(page.getByText("工程与共享目录", { exact: true })).toHaveCount(
    0,
  );
  const task = page.getByRole("button", { name: "打开任务列表" });
  await expect(task).toHaveCSS("padding-left", "12px");
  await expect(task).toHaveCSS("padding-right", "12px");
  const icon = await task.locator("svg").boundingBox();
  const label = await task.getByText("任务列表").boundingBox();
  expect(icon!.x + icon!.width).toBeLessThan(label!.x);
  await task.click();
  await expect(task).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: "关闭任务列表" }).click();
  await expect(task).toHaveAttribute("aria-expanded", "false");
});

test("conversation suggestions have balanced visible insets and insert the selected text", async ({
  page,
}) => {
  await openWorkspace(page);
  const area = page.locator(".agent-conversation-start");
  const action = area.getByRole("button", { name: "整理思路，制定创作计划" });
  await expect(action).toHaveCSS("padding-left", "12px");
  await expect(action).toHaveCSS("padding-right", "12px");
  await expect(action.locator(".lucide-clipboard-list")).toBeVisible();
  const insets = await action.evaluate((button) => {
    const box = button.getBoundingClientRect();
    const icon = button.querySelector("svg")!.getBoundingClientRect();
    const label = document.createRange();
    label.selectNodeContents(button.lastChild!);
    return [
      icon.left - box.left,
      box.right - label.getBoundingClientRect().right,
    ];
  });
  expect(Math.abs(insets[0] - insets[1])).toBeLessThan(1);
  await action.click();
  await expect(page.getByLabel("对话内容")).toHaveValue(
    "整理思路，制定创作计划",
  );
});

test("project library action cards center the icon and label together", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: "项目库" })
    .click();
  const cards = page.locator(
    ".project-library-actions .project-library-action",
  );
  await expect(cards).toHaveCount(4);
  for (const width of [390, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const card of await cards.all()) {
      const edges = await card.evaluate((button) => {
        const box = button.getBoundingClientRect();
        const icon = button
          .querySelector("svg, .ui-icon")!
          .getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(button.querySelector("strong")!);
        const label = range.getBoundingClientRect();
        return {
          left: icon.left - box.left,
          right: box.right - label.right,
          gap: label.left - icon.right,
        };
      });
      expect(edges.left).toBeGreaterThanOrEqual(12);
      expect(Math.abs(edges.left - edges.right)).toBeLessThan(1);
      expect(edges.gap).toBeGreaterThanOrEqual(8);
    }
  }
});

async function expectFloatingSettings(page: Page) {
  const panel = page.locator(".settings-panel");
  const host = page.locator('.workspace-panel-host[data-workspace="true"]');
  const canvas = page.getByTestId("infinite-canvas");
  const frame = (await panel.boundingBox())!;
  for (const surface of [host, canvas]) {
    const bounds = (await surface.boundingBox())!;
    expect(frame.x).toBeGreaterThan(bounds.x);
    expect(frame.y).toBeGreaterThan(bounds.y);
    expect(frame.x + frame.width).toBeLessThan(bounds.x + bounds.width);
    expect(frame.y + frame.height).toBeLessThan(bounds.y + bounds.height);
  }
  await expect(host).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
}

test("Pen settings shell keeps its dimensions and grouped creation preferences", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openWorkspace(page);
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  const panel = page.locator(".settings-panel");
  await expectFloatingSettings(page);
  await expect(panel.locator(".settings-nav-group-label")).toHaveText([
    "偏好",
    "账户",
    "工作空间",
    "系统与安全",
  ]);
  const panelBox = (await panel.boundingBox())!;
  const title = (await page.locator(".settings-page-title").boundingBox())!;
  expect(title.x - panelBox.x).toBe(280);
  expect(title.y - panelBox.y).toBe(76);
  expect(await panel.locator(".settings-row h3").allTextContents()).toEqual([
    "界面语言",
    "主题外观",
    "强调色",
    "浮岛布局",
    "撤销历史",
    "生成内容水印",
  ]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  await expect(page.locator(".catalog-panel")).toHaveCSS("height", "696px");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "资源管理", exact: true }).click();
  await page
    .getByRole("button", { name: "打开完整资产管理", exact: true })
    .click();
  await expect(page.locator(".asset-panel")).toHaveCSS("width", "900px");
  await expect(page.locator(".asset-panel")).toHaveCSS("height", "696px");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "资源管理", exact: true }).click();
  await expect(page.locator(".asset-panel")).toHaveCSS("width", "360px");
  const filters = page.locator(".asset-filters");
  const content = page.locator(".asset-content");
  expect(
    (await filters.boundingBox())!.y + (await filters.boundingBox())!.height,
  ).toBeLessThan((await content.boundingBox())!.y);
  await page
    .getByRole("button", { name: "打开完整资产管理", exact: true })
    .click();
  await page.getByLabel("来源筛选").selectOption("provider");
  await expect(page.locator(".asset-empty")).toBeVisible();
});

test("Pen settings float inside the visible canvas and keep the conversation draft", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openWorkspace(page);
  const draft = page.getByRole("textbox", { name: "对话内容" });
  await draft.fill("保留这个草稿");
  const collapseSidebar = page.getByRole("button", {
    name: "收起侧边栏",
    exact: true,
  });
  if (await collapseSidebar.isVisible()) await collapseSidebar.click();
  await page.getByRole("button", { name: "打开设置" }).click();
  const panel = page.locator(".settings-panel");
  await expect
    .poll(() => panel.boundingBox())
    .toEqual({ x: 160, y: 189, width: 704, height: 674 });
  for (const row of await panel
    .locator(".settings-general-section .settings-row")
    .all()) {
    const label = (await row.locator(".settings-row-copy").boundingBox())!;
    const control = (await row.locator(".settings-row-control").boundingBox())!;
    expect(control.x).toBeGreaterThan(label.x + label.width);
    expect(control.y).toBeLessThan(label.y + label.height);
  }
  await page.getByRole("button", { name: "记忆管理", exact: true }).click();
  await page.getByRole("button", { name: "收起对话", exact: true }).click();
  await expect
    .poll(() => panel.boundingBox())
    .toEqual({ x: 404, y: 189, width: 704, height: 674 });
  await page.getByRole("button", { name: "窗口", exact: true }).click();
  await page
    .getByRole("button", { name: "展开 / 收起对话", exact: true })
    .click();
  await expect(panel).toHaveAttribute("data-section", "memory");
  await expect(draft).toHaveValue("保留这个草稿");
  await expect
    .poll(() => panel.boundingBox())
    .toEqual({ x: 160, y: 189, width: 704, height: 674 });
  for (const [width, height] of [
    [1000, 480],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await expectFloatingSettings(page);
    await expect(panel).toHaveAttribute("data-section", "memory");
  }
});

test("local account and memory controls reflect the current offline state", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  await page.getByRole("button", { name: "个人资料", exact: true }).click();
  await expect(page.locator(".settings-content")).toContainText("本地创作者");
  await expect(page.locator(".settings-content")).toContainText(
    "资料保存在本机",
  );
  await expect(
    page.getByRole("button", { name: "连接云端账号", exact: true }),
  ).toHaveCount(0);
  await page.getByText("编辑资料", { exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "显示名", exact: true }),
  ).toHaveValue("本地创作者");
  await expect(
    page.getByRole("button", { name: "删除账号", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "网络与代理", exact: true }).click();
  await page.getByText("本地转发代理", { exact: true }).click();
  await expect(page.locator(".settings-content")).toContainText("本地转发代理");
  await expect(page.locator(".settings-content")).toContainText(
    "npm run proxy",
  );
  await page
    .getByRole("navigation", { name: "设置分类" })
    .getByRole("button", { name: "模型接入", exact: true })
    .click();
  await page.getByRole("button", { name: "CLI 直连", exact: true }).click();
  await expect(
    page.getByRole("combobox", { name: "CLI 工具", exact: true }),
  ).toHaveText("Codex CLI");
  await expect(
    page.getByRole("button", { name: "路径与授权指引" }),
  ).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("button", { name: "记忆管理", exact: true }).click();
  // 记忆是本地能力，开关不依赖 Codex 连接；未连接时仅"让 Codex 提炼"禁用。
  await expect(page.locator(".settings-content")).toContainText("记忆偏好");
  const toggle = page.getByRole("switch", {
    name: "记忆服务开关",
    exact: true,
  });
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await page.getByText("共享与手动提炼", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "让 Codex 提炼记忆", exact: true }),
  ).toBeDisabled();
});

test("task workbench action does not overlap the tabs and empty status is visible", async ({
  page,
}, info) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "打开任务列表", exact: true }).click();
  await expect(page.locator(".task-panel-heading")).toHaveText("任务状态");
  const action = page.getByRole("button", {
    name: "打开任务工作台",
    exact: true,
  });
  const tabs = (await page.locator(".task-panel-tabs").boundingBox())!;
  expect((await action.boundingBox())!.y).toBeGreaterThan(tabs.y + tabs.height);
  await action.click();
  await expect(page.locator(".task-panel")).toHaveCount(0);
  await expect(page.locator(".task-workbench")).toBeVisible();
  await page.screenshot({ path: info.outputPath("task-workbench-empty.png") });
  const geometry = await page
    .locator(".task-workbench-empty")
    .evaluate((el) => {
      const main = el.closest(".task-workbench-main")!;
      const area = main.getBoundingClientRect();
      const tabs = main.querySelector(".task-workbench-tabs")!;
      const empty = el.getBoundingClientRect();
      const bottom =
        area.bottom - parseFloat(getComputedStyle(main).paddingBottom);
      return {
        topGap: empty.top - tabs.getBoundingClientRect().bottom,
        bottomGap: bottom - empty.bottom,
      };
    });
  expect(geometry.topGap).toBeGreaterThan(0);
  expect(geometry.topGap).toBeCloseTo(geometry.bottomGap, 0);
});

test("landing discovery content remains reachable below the desktop fold", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto("/");
  const landing = page.locator(".start-page");
  await landing.hover({ position: { x: 10, y: 10 } });
  await page.mouse.wheel(0, 700);
  const canScroll = await landing.evaluate(
    (el) => el.scrollHeight > el.clientHeight,
  );
  if (canScroll) {
    await expect
      .poll(() => landing.evaluate((el) => el.scrollTop))
      .toBeGreaterThan(0);
  }
  await expect(
    page.locator(".start-inspiration-card strong").last(),
  ).toBeInViewport();
  expect(
    await landing.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
});

test("导入项目的高封面限制在图片区内，标题使用独立区域", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  const grid = page.locator(".project-library-content");
  await expect(grid).toBeVisible();
  const dimensions = await grid.evaluate(async (root) => {
    const card = document.createElement("div");
    card.className = "project-library-card";
    card.dataset.localWorkspace = "test-project";
    card.style.inlineSize = "280px";
    const preview = document.createElement("button");
    preview.className = "project-library-preview";
    const image = document.createElement("img");
    image.className = "project-library-cover";
    const canvas = document.createElement("canvas");
    canvas.width = 100;
    canvas.height = 600;
    image.src = canvas.toDataURL();
    const title = document.createElement("strong");
    title.textContent = "导入项目";
    preview.append(image);
    card.append(preview, title);
    root.append(card);
    await image.decode();
    return {
      cover: image.getBoundingClientRect().bottom,
      preview: preview.getBoundingClientRect().bottom,
      title: title.getBoundingClientRect().top,
    };
  });
  expect(dimensions.cover).toBeLessThanOrEqual(dimensions.preview + 1);
  expect(dimensions.cover).toBeLessThanOrEqual(dimensions.title + 1);
});
