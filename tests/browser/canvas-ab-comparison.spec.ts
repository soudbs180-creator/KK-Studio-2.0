import { expect, test } from "@playwright/test";
import { addNodeChoice } from "../support/addNodeChoice.mjs";
import { openWorkspace } from "./helpers";

test("A/B 对比图使用独立输入且断线后原图仍保留", async ({ page }, info) => {
  await openWorkspace(page);
  const original = page.getByTestId("canvas-node-image");
  await original
    .locator('input[type="file"]')
    .first()
    .setInputFiles("design/images/image-import-1.jpg");
  const add = page.getByRole("button", { name: "添加资源", exact: true });
  await add.click();
  await addNodeChoice(page, "图片");
  const result = page.getByTestId(/^canvas-node-added-image-/).first();
  await result
    .locator('input[type="file"]')
    .first()
    .setInputFiles("design/images/image-import-7.png");
  await expect(result.locator(".uploaded-image")).toBeVisible();
  await add.click();
  await addNodeChoice(page, "图片对比");
  const node = page.getByRole("region", { name: "A/B 图片对比" });
  await expect(node).toHaveAttribute("data-pencil-node", "wMv2j");
  const a = node.getByRole("combobox", { name: "A 原图" });
  const b = node.getByRole("combobox", { name: "B 结果" });
  const resultId = (await result.getAttribute("data-node-id"))!;
  const resultAnchor = result.getByRole("button", { name: /添加下游$/ });
  const portB = node.locator(".canvas-comparison-port[data-compare-input=B]");
  await resultAnchor.scrollIntoViewIfNeeded();
  const start = (await resultAnchor.boundingBox())!;
  const end = (await portB.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, {
    steps: 12,
  });
  await page.mouse.up();
  await expect(b).toHaveValue(resultId);
  await expect(node).toContainText("接入第二张图片");
  await a.selectOption("image");
  const slider = node.getByRole("slider", { name: "对比位置" });
  await slider.press("End");
  await expect(slider).toHaveValue("100");
  await slider.press("Home");
  await expect(slider).toHaveValue("0");
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("1");
  await node.getByRole("button", { name: "结束对比" }).click();
  await expect(slider).toHaveCount(0);
  await node.getByRole("button", { name: "打开对比" }).click();
  await expect(slider).toBeVisible();
  await node.screenshot({ path: info.outputPath("canvas-ab-compare.png") });
  await a.selectOption("");
  await expect(b).toHaveValue(resultId);
  await expect(slider).toHaveCount(0);
  await expect(page.locator(".project-save-state")).toContainText("已保存");
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page
    .locator(".project-library-card")
    .filter({ hasText: "Agent 验证项目" })
    .click();
  await expect(b).toHaveValue(resultId);
  await expect(a).toHaveValue("");
  await page.getByRole("button", { name: "从图片对比添加下游" }).click();
  await expect(page.getByRole("menuitem", { name: /^图片对比/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(original.locator(".uploaded-image")).toBeVisible();
  await expect(result.locator(".uploaded-image")).toBeVisible();
});
