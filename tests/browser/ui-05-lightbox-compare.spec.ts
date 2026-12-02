import { expect, test, type Locator, type Page } from "@playwright/test";
import { openWorkspace } from "./helpers";

async function uploadImage(node: Locator): Promise<void> {
  await node
    .locator('input[type="file"]')
    .first()
    .setInputFiles("public/fixtures/demo/blue-hour.png");
  await expect(node.locator(".uploaded-image")).toBeVisible();
}

test("UI-05 双击灯箱暴露 PTZpR 主路径", async ({ page }: { page: Page }) => {
  await openWorkspace(page);
  const node = page.getByTestId("canvas-node-image");
  await uploadImage(node);
  await node.locator(".uploaded-image").dblclick();

  const lightbox = page.getByRole("dialog", { name: /预览/ });
  await expect(lightbox).toBeVisible();
  await expect(lightbox.locator('[data-pencil-node="PTZpR"]')).toBeVisible();
  await expect(
    lightbox.getByRole("button", { name: /重绘|图片编辑|关闭/ }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "关闭素材预览", exact: true }).click();
  await expect(lightbox).toHaveCount(0);
});

test("点击画布空白退出灯箱，保留图片选中、缩放与重绘草稿", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openWorkspace(page);
  const node = page.getByTestId("canvas-node-image");
  await uploadImage(node);
  const image = node.locator(".uploaded-image");
  await image.click();
  const redraw = () =>
    page
      .getByRole("toolbar", { name: /^图片操作/ })
      .getByRole("button", { name: "局部重绘", exact: true })
      .click();
  const editor = page.getByRole("dialog", { name: "局部重绘" });
  const prompt = editor.getByRole("textbox", { name: "重绘指令" });
  await redraw();
  await prompt.fill("保留重绘草稿");
  await editor.getByRole("button", { name: "关闭图片编辑" }).click();

  await image.dblclick();
  const lightbox = page.getByRole("dialog", { name: /预览/ });
  await expect(lightbox).toBeVisible();
  const stage = page.getByTestId("canvas-stage");
  const before = await stage.evaluate((element) => element.style.transform);
  const blank = await page.getByTestId("infinite-canvas").evaluate((canvas) => {
    const bounds = canvas.getBoundingClientRect();
    for (let y = bounds.bottom - 48; y > bounds.top + 48; y -= 40) {
      for (let x = bounds.left + 48; x < bounds.right - 48; x += 40) {
        const target = document.elementFromPoint(x, y);
        if (target === canvas || target?.matches(".canvas-stage"))
          return { x, y };
      }
    }
    throw new Error("画布没有可点击的空白点");
  });
  await page.mouse.click(blank.x, blank.y);
  await expect(lightbox).toHaveCount(0, { timeout: 3000 });
  await expect(node).toHaveClass(/is-selected/);
  expect(await stage.evaluate((element) => element.style.transform)).toBe(
    before,
  );
  await redraw();
  await expect(prompt).toHaveValue("保留重绘草稿");
});
