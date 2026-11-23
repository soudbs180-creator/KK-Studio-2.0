import { expect, test, type Locator } from "@playwright/test";
import {
  openWorkspace,
  showCanvasNavigation,
  uploadCanvasMedia,
} from "./helpers";

async function expectIcon(button: Locator, size: number, stroke: number) {
  const glyph = button.locator(".kk-icon-slot");
  await expect(glyph).toHaveCSS("width", `${size}px`);
  await expect(glyph).toHaveCSS("height", `${size}px`);
  await expect(glyph.locator("svg > *").first()).toHaveCSS(
    "stroke-width",
    `${stroke}px`,
  );
  const hit = (await button.boundingBox())!;
  const drawn = (await glyph.boundingBox())!;
  expect(drawn.x + drawn.width / 2).toBeCloseTo(hit.x + hit.width / 2, 0);
  expect(drawn.y + drawn.height / 2).toBeCloseTo(hit.y + hit.height / 2, 0);
}

for (const [width, height] of [
  [1440, 900],
  [1024, 768],
  [390, 844],
]) {
  test(`shared canvas icon strokes and compact labels at ${width}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height });
    await openWorkspace(page);
    await showCanvasNavigation(page);
    for (const name of [
      "添加资源",
      "选择画布工具",
      "资源管理",
      "喜欢与标签",
      "帮助与快捷键",
    ]) {
      await expectIcon(
        page
          .locator(".canvas-toolbar")
          .getByRole("button", { name, exact: true }),
        28,
        1.75,
      );
    }
    await expectIcon(
      page.getByRole("button", { name: "展开画布工具", exact: true }),
      8,
      1,
    );
    await page.screenshot({ path: info.outputPath("canvas.png") });

    const image = page.getByTestId("canvas-node-image");
    await uploadCanvasMedia(image, "image");
    await image.focus();
    await image.press("Enter");
    const controls = page.getByRole("toolbar", { name: /^图片操作：/ });
    await expect(controls).toBeVisible();
    const actions = controls.locator(":scope > .kk-button");
    expect(await actions.count()).toBeGreaterThan(1);
    for (const action of await actions.all()) {
      await expect(action).toHaveCSS("font-size", "12px");
      await expect(action).toHaveCSS("line-height", "16px");
      await expect(action).toHaveCSS("font-weight", "500");
      await expect(action).toHaveCSS("align-items", "center");
    }
    await page.screenshot({ path: info.outputPath("image-actions.png") });
  });
}
