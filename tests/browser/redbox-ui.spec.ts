import { addNodeChoice } from "../support/addNodeChoice.mjs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { openWorkspace } from "./helpers";

const imageFixture = "public/fixtures/demo/blue-hour.png";

async function addImageNode(page: Page): Promise<Locator> {
  await openWorkspace(page);
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await addNodeChoice(page, "图片");
  const node = page.getByTestId(/^canvas-node-added-image-/).first();
  await expect(node).toBeVisible();
  return node;
}

test("空态图片卡片的标题在左上角且上传按钮居中", async ({ page }) => {
  const node = await addImageNode(page);
  const card = node.locator(".canvas-media-card");
  const preview = node.locator(".image-preview");
  const caption = node.locator(".canvas-card-header");
  const upload = node.getByRole("button", { name: "上传图片", exact: true });
  const [cardBox, previewBox, captionBox, uploadBox] = await Promise.all([
    card.boundingBox(),
    preview.boundingBox(),
    caption.boundingBox(),
    upload.boundingBox(),
  ]);
  expect(cardBox).not.toBeNull();
  expect(previewBox).not.toBeNull();
  expect(captionBox).not.toBeNull();
  expect(uploadBox).not.toBeNull();
  expect(captionBox!.x).toBeGreaterThanOrEqual(cardBox!.x);
  expect(captionBox!.x).toBeLessThanOrEqual(previewBox!.x + 24);
  expect(captionBox!.y).toBeLessThan(previewBox!.y);
  await expect(preview).toHaveCSS("border-radius", "16px");
  expect(
    Math.abs(
      uploadBox!.x +
        uploadBox!.width / 2 -
        (previewBox!.x + previewBox!.width / 2),
    ),
  ).toBeLessThanOrEqual(1);
});

async function uploadMainImage(node: Locator): Promise<void> {
  await node.locator('input[type="file"]').first().setInputFiles(imageFixture);
  await expect(node.locator(".uploaded-image")).toBeVisible();
  await node.locator(".uploaded-image").click();
  await expect(node.page().getByTestId("image-composer")).toBeVisible();
}

function intersects(
  first: { x: number; y: number; width: number; height: number },
  second: { x: number; y: number; width: number; height: number },
): boolean {
  return !(
    first.x + first.width <= second.x ||
    second.x + second.width <= first.x ||
    first.y + first.height <= second.y ||
    second.y + second.height <= first.y
  );
}

test("主图上传保留同节点编辑器，展开不改变参考图且操作区不遮挡", async ({
  page,
}, testInfo) => {
  const node = await addImageNode(page);
  await uploadMainImage(node);
  const editor = page.getByTestId("image-composer");
  await expect(editor.getByLabel("图片提示词")).toBeVisible();
  const source = node.locator(".uploaded-image");
  const before = await source.boundingBox();
  await editor.getByRole("button", { name: "展开提示词", exact: true }).click();
  await expect(source).toBeVisible();
  await expect.poll(() => source.boundingBox()).toEqual(before);
  await expect(editor.locator(".composer-ref-thumb")).toHaveCount(0);
  const toolbar = page.getByRole("toolbar", {
    name: "图片操作：blue-hour.png",
    exact: true,
  });
  const more = toolbar.getByRole("button", {
    name: "图片更多操作",
    exact: true,
  });
  await more.scrollIntoViewIfNeeded();
  const expand = editor.getByRole("button", {
    name: "收起提示词",
    exact: true,
  });
  const [subjectBox, moreBox, expandBox] = await Promise.all([
    source.boundingBox(),
    more.boundingBox(),
    expand.boundingBox(),
  ]);
  expect(moreBox!.height).toBe(44);
  expect(moreBox!.width).toBe(44);
  expect(intersects(subjectBox!, moreBox!)).toBe(false);
  expect(intersects(subjectBox!, expandBox!)).toBe(false);
  expect(intersects(moreBox!, expandBox!)).toBe(false);
  await more.click();
  await expect(
    page.getByRole("menuitem", { name: "喜欢", exact: true }),
  ).toBeEnabled();
  await page.keyboard.press("Escape");
  await editor.screenshot({
    path: testInfo.outputPath("main-upload-expanded.png"),
    animations: "disabled",
  });
});

test("喜欢状态在取消选择并重新选择后保持", async ({ page }, testInfo) => {
  const node = await addImageNode(page);
  await uploadMainImage(node);
  const toolbar = page.getByRole("toolbar", {
    name: "图片操作：blue-hour.png",
    exact: true,
  });
  const more = toolbar.getByRole("button", {
    name: "图片更多操作",
    exact: true,
  });
  await more.click();
  await page.getByRole("menuitem", { name: "喜欢", exact: true }).click();
  const unlike = page.getByRole("menuitem", { name: "取消喜欢", exact: true });
  await more.click();
  await expect(unlike).toBeVisible();
  await page.keyboard.press("Escape");
  await node.focus();
  await node.press("Escape");
  await expect(node).not.toHaveClass(/is-selected/);
  await node.focus();
  await node.press("Enter");
  await expect(node).toHaveClass(/is-selected/);
  await more.click();
  await expect(unlike).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("liked-after-reselect.png"),
    animations: "disabled",
  });
});

test("紧凑参考图的移除按钮可见、可命中且移除后不残留", async ({
  page,
}, testInfo) => {
  await addImageNode(page);
  const editor = page.getByTestId("image-composer");
  const chooser = page.waitForEvent("filechooser");
  await editor
    .getByRole("button", { name: "添加参考图片", exact: true })
    .click();
  await (await chooser).setFiles(imageFixture);
  await expect(editor.locator(".composer-ref-thumb")).toHaveCount(1);

  const remove = editor.getByRole("button", {
    name: "移除参考图",
    exact: true,
  });
  await expect(remove).toBeVisible();
  const hit = await remove.evaluate((button) => {
    const rect = button.getBoundingClientRect();
    const parent = button.parentElement;
    const center = document.elementFromPoint(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
    return {
      width: rect.width,
      height: rect.height,
      overflow: parent ? getComputedStyle(parent).overflow : "",
      centerIsButton: center === button || button.contains(center),
    };
  });
  expect(hit.width).toBeGreaterThan(0);
  expect(hit.height).toBeGreaterThan(0);
  expect(hit.overflow).toBe("visible");
  expect(hit.centerIsButton).toBe(true);

  await remove.click();
  await expect(editor.locator(".composer-ref-thumb")).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath("compact-reference-removed.png"),
    animations: "disabled",
  });
});

test("参考图在收起和展开提示词后保持普通列表", async ({ page }, testInfo) => {
  await addImageNode(page);
  const editor = page.getByTestId("image-composer");
  const chooser = page.waitForEvent("filechooser");
  await editor
    .getByRole("button", { name: "添加参考图片", exact: true })
    .click();
  await (await chooser).setFiles([imageFixture, imageFixture]);
  await expect(editor.locator(".composer-ref-thumb")).toHaveCount(2);

  await editor.getByRole("button", { name: "展开提示词", exact: true }).click();
  await expect(editor.locator(".reference-slot")).toHaveCount(0);
  await expect(editor.locator(".composer-ref-thumb")).toHaveCount(2);
  await expect(editor.locator(".composer-ref-thumb img").first()).toBeVisible();
  await editor.getByRole("button", { name: "收起提示词", exact: true }).click();
  await expect(editor.locator(".composer-ref-thumb")).toHaveCount(2);
  await editor.getByRole("button", { name: "展开提示词", exact: true }).click();
  await expect(editor.locator(".reference-slot")).toHaveCount(0);
  await expect(editor.locator(".composer-ref-thumb")).toHaveCount(2);
  await page.screenshot({
    path: testInfo.outputPath("reference-list-after-toggle.png"),
    animations: "disabled",
  });
});

test("底部工具栏主要按钮保持 44px 点击区与 28px 图标", async ({ page }) => {
  await openWorkspace(page);
  const toolbar = page.locator(".canvas-toolbar");
  await expect(toolbar).toBeVisible();

  const slots = await Promise.all(
    [
      ".toolbar-icon-select",
      ".toolbar-icon-assets",
      ".toolbar-icon-favorite",
    ].map((selector) => toolbar.locator(selector).boundingBox()),
  );
  for (const box of slots) {
    expect(box).not.toBeNull();
    expect(box!.width).toBe(28);
    expect(box!.height).toBe(28);
  }

  const buttons = await Promise.all(
    [".toolbar-current-tool", ".toolbar-assets", ".toolbar-save"].map(
      (selector) => toolbar.locator(selector).boundingBox(),
    ),
  );
  for (const box of buttons) {
    expect(box).not.toBeNull();
    expect(box!.width).toBe(44);
    expect(box!.height).toBe(44);
  }
});
