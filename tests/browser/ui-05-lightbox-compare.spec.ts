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
