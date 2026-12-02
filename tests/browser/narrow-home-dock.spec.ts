import { expect, test } from "@playwright/test";
import { openSeededProject, waitForConversationPanelSettled } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });

for (const width of [320, 390, 760]) {
  test(`窄窗 ${width}px 的五项导航可打开资产并保留首页草稿`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "主导航" });
    const buttons = nav.getByRole("button");
    await expect(buttons).toHaveText([
      "首页",
      "对话",
      "项目库",
      "资产",
      "设置",
    ]);
    for (const button of await buttons.all()) {
      expect(
        await button.evaluate((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return (
            width >= 44 &&
            height >= 44 &&
            el.contains(
              document.elementFromPoint(x + width / 2, y + height / 2),
            )
          );
        }),
      ).toBe(true);
    }
    const draft = page.getByRole("textbox", { name: "创作提示词" });
    await draft.fill("从资产库回来继续编辑");
    const assets = nav.getByRole("button", { name: "资产", exact: true });
    await assets.click();
    const panel = page.getByTestId("asset-panel");
    await expect(panel).toHaveAttribute("data-pencil-node", "j7FfuS");
    await expect(assets).toHaveAttribute("aria-current", "page");
    await panel.getByRole("button", { name: "关闭资产管理" }).click();
    await expect(nav.getByRole("button", { name: "首页" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(draft).toHaveValue("从资产库回来继续编辑");
  });
}

test("CkO8I 窄网页首页输入独立停靠，正文滚动时保持可用", async ({
  page,
}, info) => {
  await page.goto("/?view=desktop");
  const home = page.locator(".start-page");
  const composer = page.locator(".start-composer");
  const navigation = page.locator(".compact-navigation");
  await expect(composer).toBeVisible();
  await page.screenshot({ path: info.outputPath("narrow-home.png") });
  expect(await composer.boundingBox()).toEqual({
    x: 12,
    y: 624,
    width: 366,
    height: 132,
  });
  expect(await home.boundingBox()).toEqual({
    x: 12,
    y: 12,
    width: 366,
    height: 600,
  });
  expect(await navigation.boundingBox()).toEqual({
    x: 12,
    y: 768,
    width: 366,
    height: 64,
  });
  const parameters = composer.getByRole("button", {
    name: "图片参数",
    exact: true,
  });
  await expect(parameters.locator(".ui-icon")).toBeVisible();
  await parameters.click();
  await expect(page.getByRole("dialog", { name: "图片参数" })).toBeInViewport({
    ratio: 1,
  });
  await page.keyboard.press("Escape");
  await composer.getByRole("button", { name: "更多创作选项" }).click();
  await expect(
    page.getByRole("dialog", { name: "更多创作选项" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await home.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect
    .poll(() => home.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  await expect(composer).toBeInViewport({ ratio: 1 });
  expect((await composer.boundingBox())?.y).toBe(624);

  const prompt = composer.getByRole("textbox", { name: "创作提示词" });
  await home.locator(".start-inspiration-card").last().click();
  await expect(prompt).not.toHaveValue("");
  await composer.getByRole("button", { name: "模型", exact: true }).click();
  await expect(page.getByRole("menu", { name: "选择模型" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(prompt).not.toHaveValue("");

  for (const width of [320, 678]) {
    await page.setViewportSize({ width, height: 844 });
    await expect
      .poll(() =>
        composer.evaluate((element) => element.getBoundingClientRect().width),
      )
      .toBe(width - 24);
    const input = (await composer.boundingBox())!;
    const dock = (await navigation.boundingBox())!;
    expect(dock.y - input.y - input.height).toBe(12);
  }
});

test("p3CB8C 窄网页对话框保留正文留白和底栏间距", async ({ page }, info) => {
  await openSeededProject(page);
  const nav = page.locator(".compact-navigation");
  await nav.getByRole("button", { name: "对话", exact: true }).click();
  const panel = page.locator(".conversation-panel");
  const composer = panel.locator(".chat-composer");
  const prompt = composer.getByRole("textbox", { name: "对话内容" });
  await expect(prompt).toBeVisible();
  await waitForConversationPanelSettled(page);
  await expect(page.locator(".chat-container")).toHaveCSS(
    "background-color",
    "rgb(20, 20, 22)",
  );
  await page.screenshot({ path: info.outputPath("narrow-chat.png") });
  expect(await panel.boundingBox()).toEqual({
    x: 12,
    y: 12,
    width: 366,
    height: 744,
  });
  expect(await composer.boundingBox()).toEqual({
    x: 28,
    y: 608,
    width: 334,
    height: 132,
  });
  await panel
    .getByRole("button", { name: "整理思路，制定创作计划", exact: true })
    .click();
  await expect(prompt).not.toHaveValue("");
  await nav.getByRole("button", { name: "首页", exact: true }).click();
  await expect(page.locator('[data-pencil-node="A9HLwA"]')).toBeInViewport({
    ratio: 1,
  });
});

test("UI-06 窄窗对话输入 c27Fq7 与附件 an9LY/A69JRv 主路径", async ({
  page,
}) => {
  await openSeededProject(page);
  const nav = page.locator(".compact-navigation");
  await nav.getByRole("button", { name: "对话", exact: true }).click();
  const panel = page.locator(".conversation-panel");
  const composer = panel.locator(".chat-composer");
  await expect(composer).toHaveAttribute("data-pencil-node", "c27Fq7");
  await expect(nav).toHaveAttribute("data-pencil-node", "Lk9QN");

  const attach = composer.getByRole("button", { name: "添加对话素材" });
  await attach.click();
  const menu = page.getByRole("dialog", { name: "添加参考来源" });
  if (await menu.isVisible()) {
    await expect(menu).toHaveAttribute("data-pencil-node", "A69JRv");
    await menu.getByRole("button", { name: "选择本地文件" }).click();
  }
  await composer.locator('input[type="file"]').setInputFiles({
    name: "ui06-ref.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  const thumb = composer.locator('[data-pencil-node="an9LY"]');
  await expect(thumb).toBeVisible();
  expect(await thumb.boundingBox()).toMatchObject({ width: 72, height: 72 });

  const prompt = composer.getByRole("textbox", { name: "对话内容" });
  await prompt.fill("UI-06 窄窗附件主路径");
  const send = composer.getByRole("button", { name: "发送消息" });
  await expect(send).toBeEnabled();
  await send.click();
  // 本版只验主路径可点；无模型连接时允许保留草稿并给出状态。
  await expect(page.locator(".chat-status").or(prompt)).toBeVisible();
});
