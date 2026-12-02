import { addNodeChoice } from "../support/addNodeChoice.mjs";
import { expect, test } from "@playwright/test";
import {
  openConversationOptions,
  expandSidebar,
  openSeededProject,
  showCanvasNavigation,
} from "./helpers";

const openWorkspace = openSeededProject;

test("画布背景在点和网格之间切换，且不污染对话面板", async ({ page }) => {
  await openWorkspace(page);
  await showCanvasNavigation(page);
  const canvas = page.getByTestId("infinite-canvas");
  const pattern = page.getByRole("button", { name: "画布背景", exact: true });
  await expect(pattern).toHaveAttribute("aria-expanded", "false");
  await expect(pattern.locator(".toolbar-icon")).toBeVisible();
  await pattern.click();
  await page.getByRole("button", { name: "网格背景", exact: true }).click();
  const dots = pattern;
  await expect(dots).toHaveAttribute("aria-expanded", "false");
  await expect(dots.locator(".toolbar-icon")).toBeVisible();
  await expect(canvas).toHaveClass(/canvas-pattern-grid/);
  await expect(canvas).toHaveCSS("background-image", /linear-gradient/);
  await expect(canvas).toHaveCSS("background-color", "rgb(10, 10, 10)");
  const panelPattern = await page
    .locator(".conversation-panel")
    .evaluate(
      (element) => getComputedStyle(element, "::before").backgroundImage,
    );
  // Figma 1:8090 has an opaque panel; changing the canvas background must
  // not add the canvas pattern to the conversation surface.
  expect(panelPattern).toBe("none");
});

test("视频声音默认关闭，关联连线随选择高亮且无端点粒子", async ({ page }) => {
  await openWorkspace(page);
  const video = page.getByTestId("canvas-node-video1");
  await video.focus();
  await page.keyboard.press("Enter");
  const voice = page.getByRole("button", { name: "视频声音" });
  await expect(voice).toHaveAttribute("aria-pressed", "false");

  const image = page.getByTestId("canvas-node-image");
  await image.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".connection.is-related")).toHaveCount(2);
  for (const path of await page
    .locator(
      ".connection.is-related .canvas-connectors > path:not(.connection-hit)",
    )
    .all()) {
    await expect(path).toHaveCSS("stroke", "rgb(62, 62, 68)");
    await expect(path).toHaveCSS("stroke-width", "2px");
  }
  await expect(
    page.locator(".connection.is-related > svg.canvas-connectors circle"),
  ).toHaveCount(0);
  await video.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".connection.is-related")).toHaveCount(1);
  await expect(
    page.locator(".connection.is-related > svg.canvas-connectors circle"),
  ).toHaveCount(0);
});

test("图片和视频占位图共享统一视觉尺寸", async ({ page }) => {
  await openWorkspace(page);
  for (const [nodeId, label] of [
    ["image", "上传图片"],
    ["video1", "上传视频"],
  ]) {
    const node = page.getByTestId(`canvas-node-${nodeId}`);
    const slot = node.locator(".canvas-empty-image-slot");
    const body = node.locator(".image-preview, .video-placeholder");
    await expect(body).toHaveCSS("width", "320px");
    await expect(body).toHaveCSS("height", "180px");
    const upload = slot.getByRole("button", { name: label });
    await expect(upload).toBeEnabled();
    await expect(upload).toHaveCSS("height", "40px");
  }
});

test("对话空态在消息区垂直居中，语音输入默认关闭且可用", async ({ page }) => {
  await openWorkspace(page);
  await openConversationOptions(page);
  await page.getByLabel("执行方式").selectOption("direct");
  const messages = page.locator(".conversation-messages");
  const empty = page.locator(".conversation-empty");
  await expect(empty).toBeVisible();
  await expect(
    messages.getByRole("button", { name: "复制消息", exact: true }),
  ).toHaveCount(0);
  const messagesBox = (await messages.boundingBox())!;
  const emptyBox = (await empty.boundingBox())!;
  const messagesCenter = messagesBox.y + messagesBox.height / 2;
  const emptyCenter = emptyBox.y + emptyBox.height / 2;
  expect(Math.abs(emptyCenter - messagesCenter)).toBeLessThanOrEqual(2);
  const panelPattern = await page
    .locator(".conversation-panel")
    .evaluate(
      (element) => getComputedStyle(element, "::before").backgroundImage,
    );
  expect(panelPattern).toBe("none");
  const voice = page.getByRole("button", { name: "开启语音输入" });
  await expect(voice).toBeEnabled();
  await expect(voice).toHaveAttribute("aria-pressed", "false");
  await expect(voice).toHaveCSS("opacity", "1");
  await expect(voice).toHaveCSS("height", "32px");
  await expect(voice.locator(".ui-icon")).toHaveCSS("width", "16px");
  await expect(voice.locator(".ui-icon")).toHaveCSS("height", "16px");
  await expect(voice.locator(".kk-icon-slot svg > *").first()).toHaveCSS(
    "stroke-width",
    "1px",
  );
  await expect(page.locator(".chat-composer textarea")).toHaveCSS(
    "font-size",
    "16px",
  );
  await expect(page.locator(".chat-composer textarea")).toHaveCSS(
    "line-height",
    "24px",
  );
  const mode = page.getByRole("button", { name: "AI权限模式" });
  await expect(mode).toHaveText("自动");
  await mode.click();
  const modeMenu = page.getByRole("menu");
  await expect(modeMenu).toBeVisible();
  await modeMenu.getByRole("menuitemradio", { name: "自动" }).click();
  await expect(mode).toHaveText("自动");
  await expect(
    page.getByRole("status").filter({ hasText: "自动模式" }),
  ).toBeVisible();
});

test("画布工具栏分隔线保持竖向居中", async ({ page }) => {
  await openWorkspace(page);
  const toolbar = page.getByRole("toolbar", { name: "画布工具" });
  const toolbarBox = (await toolbar.boundingBox())!;
  const dividers = toolbar.locator(":scope > .toolbar-divider");
  await expect(dividers).toHaveCount(2);
  for (const divider of await dividers.all()) {
    const box = (await divider.boundingBox())!;
    // Current canvas toolbar uses a 4px hit slot with a 1x20px painted line.
    expect(box.width).toBe(4);
    expect(box.height).toBe(20);
    const line = await divider.evaluate((node) => {
      const style = getComputedStyle(node, "::before");
      return { width: style.width, height: style.height };
    });
    expect(line.width).toBe("1px");
    expect(line.height).toBe("20px");
    expect(
      Math.abs(box.y + box.height / 2 - (toolbarBox.y + toolbarBox.height / 2)),
    ).toBeLessThanOrEqual(1);
  }
});

test("画布工具栏菜单使用可读的控件与菜单尺寸", async ({ page }) => {
  await openWorkspace(page);
  const toolbar = page.getByRole("toolbar", { name: "画布工具" });
  await toolbar
    .getByRole("button", { name: "展开画布工具", exact: true })
    .click();
  const toolMenu = toolbar.locator(".canvas-tool-menu");
  await expect(toolMenu).toBeVisible();
  expect((await toolMenu.boundingBox())!).toMatchObject({
    width: 240,
    height: 98,
  });
  await page.keyboard.press("Escape");
  await toolbar.locator(".toolbar-help").click();
  const helpMenu = toolbar.locator(".canvas-help-menu");
  await expect(helpMenu).toBeVisible();
  expect((await helpMenu.boundingBox())!).toMatchObject({
    width: 240,
    height: 98,
  });
});

test("侧栏收起后展开入口回到品牌位并隐藏兔子标志", async ({ page }) => {
  await page.goto("/");
  await expandSidebar(page);
  await page.getByRole("button", { name: "收起侧边栏" }).click();
  const sidebar = page.getByRole("complementary", { name: "工作台侧栏" });
  await expect(sidebar.locator(".brand .logo")).toBeHidden();
  const toggle = sidebar.getByRole("button", { name: "展开侧边栏" });
  const brand = await sidebar.locator(".brand").boundingBox();
  const toggleBox = await toggle.boundingBox();
  expect(toggleBox!.y).toBeGreaterThanOrEqual(brand!.y);
  expect(toggleBox!.y).toBeLessThan(brand!.y + brand!.height + 12);
});

test("真实未分组项目可改名，删除需要确认", async ({ page }) => {
  await page.goto("/");
  await expandSidebar(page);
  await page.getByRole("button", { name: "创建未分组项目" }).click();
  const project = page.locator(".project-entry").first();
  await project.getByRole("textbox", { name: "项目名称" }).fill("初始项目");
  await project.getByRole("textbox", { name: "项目名称" }).press("Enter");
  await expect(project.getByRole("button", { name: "置顶项目" })).toBeVisible();
  await project.getByRole("button", { name: "更多项目设置" }).click();
  const menu = page.getByRole("menu", { name: "项目设置" });
  await expect(menu).toBeVisible();
  await menu.getByRole("menuitem", { name: "改名字" }).click();
  await project.getByRole("textbox", { name: "项目名称" }).fill("新项目");
  await project.getByRole("textbox", { name: "项目名称" }).press("Enter");
  await expect(project.getByRole("button", { name: /新项目/ })).toBeVisible();
  await project.getByRole("button", { name: "更多项目设置" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("menuitem", { name: "删除项目" }).click();
  await expect(page.locator(".project-entry")).toHaveCount(0);
});

test("文案卡四种写作方式实际更新指令", async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "从图片创建卡片添加下游" }).click();
  await addNodeChoice(page, "文本");
  const node = page.getByTestId(/^canvas-node-added-text-/).nth(0);
  await expect(node).toBeVisible();
  await node.focus();
  await page.keyboard.press("Enter");
  const editor = page.getByTestId("text-composer");
  const mode = editor.getByRole("combobox", { name: "文案创作方式" });
  const prompt = editor.getByLabel("文案提示词");
  await expect(mode.getByRole("option")).toHaveCount(4);
  await prompt.fill("海边的一天");
  for (const [value, instruction] of [
    ["prompt", /请.*提示词[\s\S]*海边的一天/],
    ["script", /请.*剧本[\s\S]*海边的一天/],
    ["plan", /请.*策划案[\s\S]*海边的一天/],
    ["custom", /^海边的一天$/],
  ] as const) {
    await mode.selectOption(value);
    await expect(prompt).toHaveValue(instruction);
  }
});
