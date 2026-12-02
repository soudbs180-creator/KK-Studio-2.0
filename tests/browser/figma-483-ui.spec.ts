import { chooseCliTool } from "./helpers";
import { expect, test } from "@playwright/test";
import { startAgentServer } from "../helpers/agentServer";
import {
  touchTest,
  openOfficialApi,
  openModelChannel,
  openSeededProject,
} from "./helpers";

test.use({ reducedMotion: "reduce" });

test("首页没有 API 图片连接时仍可选择账号内置生图，API 目录保持空态和配置入口", async ({
  page,
}) => {
  const agent = await startAgentServer("idle");
  try {
    await page.goto("/");
    await page.getByRole("button", { name: "打开设置", exact: true }).click();
    await page.getByRole("button", { name: "模型接入", exact: true }).click();
    await openModelChannel(page, "CLI 直连");
    await chooseCliTool(page, "Codex CLI");
    await page.getByText("高级连接选项", { exact: true }).click();
    await page.getByLabel("Agent 地址").fill(agent.url);
    await page.getByRole("button", { name: "连接 Agent", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "已连接", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "返回工作区", exact: true }).click();
    await page.getByRole("button", { name: "模型", exact: true }).click();
    const menu = page.getByRole("menu", { name: "选择模型" });
    const builtin = menu.getByRole("menuitemradio", {
      name: /^Codex 内置生图/,
    });
    await expect(menu.getByRole("menuitemradio")).toHaveCount(2);
    await expect(builtin).toHaveAttribute("aria-checked", "true");
    await expect(builtin).not.toHaveAttribute("aria-disabled", "true");
    await builtin.click();
    await expect(
      page.getByRole("button", { name: "模型", exact: true }),
    ).toContainText("Codex 内置生图");
    await page.getByRole("button", { name: "模型", exact: true }).click();
    await menu.getByRole("tab", { name: "图像生成", exact: true }).click();
    await expect(menu.getByRole("menuitemradio")).toHaveCount(2);
    await expect(builtin).toHaveAttribute("aria-checked", "true");
    await expect(
      menu.getByRole("button", { name: "模型接入…", exact: true }),
    ).toBeVisible();
  } finally {
    await agent.close();
  }
});

test("Figma 483 首页输入保持紧凑尺寸，额外能力仍可访问", async ({ page }) => {
  await page.goto("/");
  const composer = page.locator(".start-composer");
  const desktop = (await composer.boundingBox())!;
  // Pen cmpf_5d is the desktop home composer.
  expect(desktop.width).toBe(736);
  expect(desktop.height).toBe(152);
  await expect(page.locator(".start-prompt-library")).toHaveCount(0);
  await expect(
    composer.getByRole("button", { name: "开始创建项目" }),
  ).toBeDisabled();
  await expect(page.getByText("先写下一句创意，再开始创建项目。")).toHaveCount(
    0,
  );
  await page.getByLabel("创作提示词").focus();
  await expect(page.getByLabel("创作提示词")).toBeFocused();
  const chooser = page.waitForEvent("filechooser");
  await composer.getByRole("button", { name: "添加参考素材" }).click();
  expect((await chooser).isMultiple()).toBe(true);
  const model = composer.getByRole("button", { name: "模型", exact: true });
  await model.click();
  const menu = composer.getByRole("menu", { name: "选择模型" });
  await expect(menu.getByLabel("生成数量")).toHaveCount(0);
  await expect(menu.getByLabel("隐私模式")).toHaveCount(0);
  await model.click();
  expect((await composer.boundingBox())!.height).toBe(desktop.height);
  await page.setViewportSize({ width: 390, height: 844 });
  const available = await page
    .locator(".start-hero")
    .evaluate((element) => element.clientWidth);
  await expect(composer).toHaveCSS("width", `${available}px`);
  await expect
    .poll(async () => (await composer.boundingBox())!.height)
    .toBe(132);
  const phone = (await composer.boundingBox())!;
  expect(phone.width).toBe(available);
  expect(phone.x).toBeGreaterThanOrEqual(0);
  expect(phone.x + phone.width).toBeLessThanOrEqual(390);
  expect(phone.height).toBe(132);
  const row = await composer
    .locator(".start-composer-footer")
    .evaluate((footer) =>
      [
        ".start-add-button",
        ".start-model-picker > button",
        ".start-more-button",
        ".start-submit-button",
      ].map((selector) => {
        const rect = footer.querySelector(selector)!.getBoundingClientRect();
        return { x: rect.x, y: rect.y, height: rect.height };
      }),
    );
  expect(row.slice(0, 3).map((item) => item.x)).toEqual(
    [...row.slice(0, 3).map((item) => item.x)].sort((a, b) => a - b),
  );
  expect(row.slice(3).map((item) => item.x)).toEqual(
    [...row.slice(3).map((item) => item.x)].sort((a, b) => a - b),
  );
  expect(row.map((control) => control.height)).toEqual([32, 32, 32, 44]);
  // Controls wrap by actual width while each hit target stays inside the card.
  for (const control of row) {
    expect(control.y).toBeGreaterThanOrEqual(phone.y);
    expect(control.y + control.height).toBeLessThanOrEqual(
      phone.y + phone.height,
    );
  }
});

test("首页模型弹层选择真实 API 图片模型并保存连接身份", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "模型", exact: true }).click();
  await page
    .getByRole("menu", { name: "选择模型" })
    .getByRole("button", { name: "模型接入…", exact: true })
    .click();
  await openOfficialApi(page);
  const providerForm = page.locator(".provider-form");
  const advanced = providerForm
    .locator("details.settings-usage-guide")
    .filter({ hasText: "展开连接名称与模型" });
  await advanced.locator("summary").click();
  await expect(advanced).toHaveAttribute("open", "");
  await page.getByLabel("提供商", { exact: true }).fill("星河 API");
  await page.getByLabel("接口地址").fill("https://models.example.test/v1");
  await page.getByLabel("API Key", { exact: true }).fill("fixture-key");
  await page.getByLabel("模型名称").fill("image-test");
  await page.getByRole("button", { name: "保存连接", exact: true }).click();
  await page.getByLabel("提供商", { exact: true }).fill("星河 API B");
  await page.getByLabel("接口地址").fill("https://models-b.example.test/v1");
  await page.getByLabel("API Key", { exact: true }).fill("fixture-key-b");
  await page.getByLabel("模型名称").fill("image-second");
  await page.getByRole("button", { name: "保存连接", exact: true }).click();
  await page.getByRole("button", { name: "返回工作区" }).click();
  await page.getByRole("button", { name: "模型", exact: true }).click();
  const menu = page.getByRole("menu", { name: "选择模型" });
  await menu.getByRole("tab", { name: "图像生成", exact: true }).click();
  const choice = page
    .getByRole("menu", { name: "选择模型" })
    .getByRole("menuitemradio", { name: /image-test.*星河 API/ });
  await expect(choice).toBeVisible();
  const options = menu.locator(
    '[role="menuitemradio"]:not([aria-disabled="true"])',
  );
  expect(await options.count()).toBeGreaterThan(1);
  await options.first().focus();
  await options.first().press("End");
  await expect(options.last()).toBeFocused();
  await options.last().press("Home");
  await expect(options.first()).toBeFocused();
  await options.first().press("ArrowDown");
  await expect(options.nth(1)).toBeFocused();
  await options.nth(1).press("ArrowUp");
  await expect(options.first()).toBeFocused();
  const search = menu.getByRole("searchbox", {
    name: "搜索模型、推理能力或厂商",
  });
  await search.fill("image");
  await search.press("ArrowLeft");
  await expect(search).toBeFocused();
  expect(
    await search.evaluate(
      (input) => (input as HTMLInputElement).selectionStart,
    ),
  ).toBe(4);
  await search.press("Home");
  expect(
    await search.evaluate(
      (input) => (input as HTMLInputElement).selectionStart,
    ),
  ).toBe(0);
  await search.clear();
  await choice.click();
  await page.reload();
  await page.getByRole("button", { name: "模型", exact: true }).click();
  await expect(
    page
      .getByRole("menu", { name: "选择模型" })
      .getByRole("menuitemradio", { name: /image-test.*星河 API/ }),
  ).toHaveAttribute("aria-checked", "true");
});

test("搜索六类保持点击、方向键导航、单一选中与关闭回焦", async ({ page }) => {
  await page.goto("/");
  const opener = page.getByRole("button", { name: "搜索", exact: true });
  await opener.click();
  const dialog = page.getByTestId("catalog-panel");
  const tabs = dialog.getByRole("tablist", { name: "搜索分类" });
  await expect(tabs.getByRole("tab")).toHaveText([
    "全部",
    "资产",
    "项目",
    "画布",
    "提示词",
    "标签",
  ]);
  const selected = (name: string) =>
    tabs.getByRole("tab", { name, exact: true });
  await selected("项目").click();
  await expect(selected("项目")).toHaveAttribute("aria-selected", "true");
  await expect(
    dialog.getByRole("tabpanel", { name: "项目", exact: true }),
  ).toBeVisible();
  await selected("项目").focus();
  await selected("项目").press("End");
  await expect(selected("标签")).toBeFocused();
  await expect(selected("标签")).toHaveAttribute("aria-selected", "true");
  await selected("标签").press("Home");
  await expect(selected("全部")).toBeFocused();
  await selected("全部").press("ArrowRight");
  await expect(selected("资产")).toBeFocused();
  await expect(selected("资产")).toHaveAttribute("aria-selected", "true");
  await selected("资产").press("ArrowLeft");
  await expect(selected("全部")).toBeFocused();
  await expect(selected("全部")).toHaveAttribute("aria-selected", "true");
  await expect(tabs.locator('[aria-selected="true"]')).toHaveCount(1);
  await expect(tabs.locator('[tabindex="0"]')).toHaveCount(1);
  await expect(tabs.locator('[tabindex="-1"]')).toHaveCount(5);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("Figma 483 画布输入与模型菜单采用独立尺寸", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1038 });
  await openSeededProject(page);
  await page.locator(".image-preview").click();
  const composer = page.getByTestId("image-composer");
  await page.screenshot({
    path: test
      .info()
      .outputPath(
        "changes/2026-09-24-ui-regression/evidence/web-canvas-composer-1440.png",
      ),
  });
  await composer.screenshot({
    path: test
      .info()
      .outputPath(
        "changes/2026-09-24-ui-regression/evidence/web-canvas-composer-component.png",
      ),
  });
  const frame = (await composer.boundingBox())!;
  const zoom = await page
    .locator(".canvas-stage")
    .evaluate((element) =>
      parseFloat(element.style.getPropertyValue("--canvas-scale")),
    );
  expect(frame.width).toBeCloseTo(652 * zoom, 1);
  expect(frame.height).toBeCloseTo(214 * zoom, 1);
  await expect(composer).toHaveCSS("border-radius", "20px");
  const modelButton = composer.locator(".model-button");
  const modelGeometry = await modelButton.evaluate((button) => {
    const box = button.getBoundingClientRect();
    const label = button.querySelector<HTMLElement>(".model-name")!;
    const style = getComputedStyle(button);
    const hit = document.elementFromPoint(
      box.x + box.width / 2,
      box.y + box.height / 2,
    );
    return {
      width: box.width,
      height: box.height,
      labelWidth: label.clientWidth,
      fullLabelWidth: label.scrollWidth,
      fontSize: parseFloat(style.fontSize),
      alignment: style.justifyContent,
      hit: hit === button || (hit !== null && button.contains(hit)),
    };
  });
  expect(modelGeometry.width).toBeGreaterThanOrEqual(32);
  expect(modelGeometry.width).toBeLessThanOrEqual(260);
  expect(modelGeometry.height).toBeCloseTo(32 * zoom, 1);
  expect(modelGeometry.labelWidth).toBeGreaterThanOrEqual(
    modelGeometry.fullLabelWidth,
  );
  expect(modelGeometry.fontSize).toBeGreaterThanOrEqual(12);
  expect(modelGeometry.alignment).toBe("center");
  expect(modelGeometry.hit).toBe(true);
  // Pen cmpf_1p uses an inline parameter capsule with a model-dependent label.
  const params = composer.locator(".image-params");
  const parameterGeometry = await params.evaluate((button) => {
    const box = button.getBoundingClientRect();
    const label = button.querySelector("span")!;
    return {
      height: box.height,
      labelFits: label.scrollWidth <= label.clientWidth,
      right: box.right,
    };
  });
  expect(parameterGeometry.height).toBeCloseTo(32 * zoom, 1);
  expect(parameterGeometry.labelFits).toBe(true);
  expect(parameterGeometry.right).toBeLessThanOrEqual(frame.x + frame.width);
  await params.click();
  await expect(
    composer.getByRole("dialog", { name: "图片参数" }),
  ).toBeVisible();
  await params.click();
  await composer.getByRole("button", { name: "画布模型" }).click();
  const menu = composer.getByRole("menu", { name: "选择模型" });
  const box = (await menu.boundingBox())!;
  expect(box.width).toBeCloseTo(320 * zoom, 1);
  expect(box.height).toBeGreaterThan(64);
  expect(box.height).toBeLessThanOrEqual(520);
  await page.screenshot({
    path: test
      .info()
      .outputPath(
        "changes/2026-09-24-ui-regression/evidence/web-canvas-composer-model-1440.png",
      ),
  });
  await menu.screenshot({
    path: test
      .info()
      .outputPath(
        "changes/2026-09-24-ui-regression/evidence/web-canvas-model-menu-component.png",
      ),
  });
  await expect(menu.getByRole("group", { name: "模型渠道" })).toBeHidden();
  const search = (await menu.getByRole("searchbox").boundingBox())!;
  const scope = (await menu.locator(".kk-model-scope").boundingBox())!;
  expect(search.y).toBeGreaterThanOrEqual(scope.y + scope.height);
  expect(search.width).toBeGreaterThan(box.width * 0.85);
});

touchTest(
  "手机首页对话入口创建空白上下文并由同一按钮收起",
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByLabel("创作提示词", { exact: true })).toBeVisible();
    await expect(page.locator(".creation-storage-notice")).toHaveCount(0);
    const chatTab = page.getByRole("button", { name: "对话", exact: true });
    await chatTab.click();
    await expect(page.locator(".workspace-content")).toBeVisible();
    await expect(page.locator(".conversation-panel")).toBeVisible();
    await expect(chatTab).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".image-preview")).toHaveCount(0);
    await chatTab.click();
    await expect(page.locator(".conversation-panel")).toBeHidden();
    await expect(chatTab).not.toHaveAttribute("aria-current", "page");
    await page.getByRole("button", { name: "应用功能菜单" }).click();
    await page
      .getByRole("menu", { name: "应用功能" })
      .getByRole("menuitem", { name: "展开 / 收起对话" })
      .click();
    await expect(page.locator(".conversation-panel")).toBeVisible();
    await expect(chatTab).toHaveAttribute("aria-current", "page");
  },
);

for (const width of [834, 1920]) {
  test(`对话保持展开且 ${width}px 开关前后坐标一致`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 834 ? 900 : 1080 });
    await openSeededProject(page);
    const panel = page.locator(".conversation-panel");
    const close = panel.getByRole("button", { name: "收起对话" });
    if (await close.isVisible()) await close.click();
    const opener = page.getByRole("button", { name: "打开对话" });
    await opener.click({ trial: true });
    const before = (await opener.boundingBox())!;
    const sidebarToggle = (await page
      .locator(".sidebar-toggle")
      .boundingBox())!;
    // The sidebar brand rail and canvas HUD have independent Figma insets.
    const canvasBox = (await page
      .getByTestId("infinite-canvas")
      .boundingBox())!;
    expect(before.y - canvasBox.y).toBe(28);
    expect(sidebarToggle.y).toBe(width === 834 ? 82 : 86);
    expect(sidebarToggle.height).toBe(32);
    for (const name of ["打开任务列表", "画布缩放", "整理画布"]) {
      const control = (await page.getByRole("button", { name }).boundingBox())!;
      expect(
        Math.abs(control.y + control.height / 2 - before.y - before.height / 2),
      ).toBeLessThanOrEqual(1);
    }
    await opener.click();
    await expect(panel).toBeVisible();
    await page.locator(".topbar").click({ position: { x: 8, y: 8 } });
    await expect(panel).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeVisible();
    const after = (await close.boundingBox())!;
    const panelBox = (await panel.boundingBox())!;
    expect(after.x).toBeGreaterThanOrEqual(panelBox.x);
    expect(after.x + after.width).toBeLessThanOrEqual(
      panelBox.x + panelBox.width,
    );
    expect(after.y).toBeGreaterThanOrEqual(panelBox.y);
    await close.click({ trial: true });
    await close.click();
    await expect(panel).toBeHidden();
    await expect
      .poll(async () => (await opener.boundingBox())!.x)
      .toBe(before.x);
    expect((await opener.boundingBox())!.y).toBe(before.y);
  });
}
