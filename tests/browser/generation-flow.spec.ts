import { addNodeChoice } from "../support/addNodeChoice.mjs";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { configureMediaNode } from "./mediaHelpers";

async function openWorkspace(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await expect(page.getByRole("region", { name: "无限画布" })).toBeVisible();
}

test("图片上传预览和重绘未配置时保留草稿并打开供应商设置", async ({ page }) => {
  await openWorkspace(page);
  await expect(
    page.getByRole("button", { name: "示范素材", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await addNodeChoice(page, "图片");
  const source = page.getByTestId(/^canvas-node-added-image-/).nth(0);
  await source
    .locator('input[type="file"]')
    .first()
    .setInputFiles("public/fixtures/demo/blue-hour.png");
  await expect(source.locator(".uploaded-image")).toBeVisible();
  await source.locator(".uploaded-image").click();
  const actions = page.getByRole("toolbar", { name: /^图片操作：/ });
  await actions.getByRole("button", { name: "图片更多操作" }).click();
  await page.getByRole("menuitem", { name: "预览", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "预览参考图片" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "关闭素材预览" }).click();
  await actions.getByRole("button", { name: "局部重绘" }).click();
  await expect(page.getByRole("dialog", { name: "局部重绘" })).toBeVisible();
  const redrawPrompt = "保留主体，替换为蓝调夜景";
  await page.getByLabel("重绘指令").fill(redrawPrompt);
  await expect(
    page.getByRole("button", { name: "开始重绘", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("dialog", { name: "局部重绘" })
    .getByRole("button", { name: "前往模型设置", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "设置", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "模型接入", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("重绘指令")).toHaveValue(redrawPrompt);
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  // The uploaded 主体 remains the generation source and keeps its composer.
  const generator = page.getByTestId("image-composer");
  await generator.getByLabel("图片提示词").fill("海边的蓝调时刻");
  await generator
    .getByRole("button", { name: "生成数量", exact: true })
    .click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Escape");
  await expect(generator.locator(".local-generation-status")).toContainText(
    "配置图片模型",
  );
  await expect(
    generator.getByRole("button", { name: "生成图片", exact: true }),
  ).toBeDisabled();
  await generator
    .getByRole("button", { name: "前往模型设置", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "设置", exact: true }),
  ).toBeVisible();
  await expect(generator.getByLabel("图片提示词")).toHaveValue(
    "海边的蓝调时刻",
  );
  await expect(
    page.locator(
      "article.canvas-media-card[data-source=demo][data-kind=image]",
    ),
  ).toHaveCount(0);
  await expect(page.getByTestId(/^connector-added-image-/)).toHaveCount(0);
});

test("音频草稿选中后在卡片下方输入，speech归档原件可播放与重载", async ({
  page,
}) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await addNodeChoice(page, "音频");
  const source = page.getByTestId(/^canvas-node-added-audio-/).nth(0);
  const body = (await source.locator(".canvas-card-body").boundingBox())!;
  const composer = page.getByTestId("audio-composer");
  await expect(composer).toBeVisible();
  expect((await composer.boundingBox())!.y).toBeGreaterThan(
    body.y + body.height,
  );
  await configureMediaNode(page, source, "audio");
  let posts = 0;
  await page.route("http://127.0.0.1:19438/v1/audio/speech", async (route) => {
    posts++;
    expect(route.request().postDataJSON()).toEqual({
      model: "tts-1",
      input: "欢迎使用语音朗读",
      voice: "alloy",
      response_format: "mp3",
      speed: 1,
    });
    await route.fulfill({
      path: "tests/fixtures/media/silence.mp3",
      contentType: "audio/mpeg",
    });
  });
  await composer.getByLabel("音频提示词").fill("欢迎使用语音朗读");
  await composer.getByRole("button", { name: "生成音频", exact: true }).click();
  const result = page.locator(
    'article.canvas-media-card[data-source="provider"][data-kind="audio"]',
  );
  await expect(result).toHaveCount(1);
  const media = result.locator("audio");
  const play = result.getByRole("button", { name: /^播放/ });
  await expect(play).toBeVisible();
  await expect
    .poll(() => media.evaluate((el) => el.readyState))
    .toBeGreaterThanOrEqual(2);
  await play.click();
  await expect
    .poll(() => media.evaluate((el) => el.currentTime))
    .toBeGreaterThan(0);
  await expect(page.locator(".project-save-state")).toContainText("已保存");
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.locator(".project-library-card").first().click();
  await expect(result).toHaveCount(1);
  await expect(play).toBeVisible();
  await expect
    .poll(() => media.evaluate((el) => el.readyState))
    .toBeGreaterThanOrEqual(2);
  expect(posts).toBe(1);
});
