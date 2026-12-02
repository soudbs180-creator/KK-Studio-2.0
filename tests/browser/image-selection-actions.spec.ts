import { addNodeChoice } from "../support/addNodeChoice.mjs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  openWorkspace,
  showCanvasNavigation,
  panCanvasToRevealAction,
} from "./helpers";

const productionOrigin = "http://127.0.0.1:1423";

const toolbar = (page: Page) =>
  page.getByRole("toolbar", { name: /^图片操作：/ });

for (const width of [390, 320]) {
  test(`${width} 已有图片展开手机编辑器时不重复上传且保留草稿`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await openWorkspace(page);
    const node = page.getByTestId("canvas-node-image");
    await uploadImage(node);
    await node.focus();
    await node.press("Enter");
    await showCanvasNavigation(page);
    await page.getByRole("button", { name: "画布缩放", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "50%", exact: true }).click();
    const editor = page.getByTestId("image-composer");
    await editor.getByLabel("图片提示词").fill("真实上传保留编辑器草稿");
    await editor
      .getByRole("button", { name: "展开提示词", exact: true })
      .click();
    const position = await node.evaluate((element) => ({
      left: (element as HTMLElement).style.left,
      top: (element as HTMLElement).style.top,
    }));
    await expect(
      node.getByRole("button", { name: "上传图片", exact: true }),
    ).toHaveCount(0);
    await expect(
      toolbar(page).getByRole("button", { name: "上传图片", exact: true }),
    ).toHaveCount(0);
    await expect(node.locator(".uploaded-image")).toBeVisible();
    await expect(editor.getByLabel("图片提示词")).toHaveValue(
      "真实上传保留编辑器草稿",
    );
    for (const control of [
      editor.getByRole("button", { name: "画布模型", exact: true }),
      editor.locator('[data-control="params"] > button'),
      editor.getByRole("button", { name: "生成数量", exact: true }),
    ]) {
      await control.scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          control.evaluate((element) => {
            const rect = element.getBoundingClientRect();
            const hit = document.elementFromPoint(
              rect.x + rect.width / 2,
              rect.y + rect.height / 2,
            );
            return element === hit || Boolean(hit && element.contains(hit));
          }),
        )
        .toBe(true);
    }
    expect(
      await node.evaluate((element) => ({
        left: (element as HTMLElement).style.left,
        top: (element as HTMLElement).style.top,
      })),
    ).toEqual(position);
  });
}

async function uploadImage(node: Locator): Promise<void> {
  await node
    .locator('input[type="file"]')
    .first()
    .setInputFiles("public/fixtures/demo/blue-hour.png");
  await expect(node.locator(".uploaded-image")).toBeVisible();
}

async function selectImage(page: Page, node: Locator): Promise<void> {
  await node.locator(".uploaded-image").click();
  await expect(node).toHaveClass(/is-selected/);
  try {
    await expect(toolbar(page)).toBeVisible();
  } catch (cause) {
    console.log(
      "Selected image geometry",
      await page.evaluate(() => {
        const rect = (selector: string) => {
          const element = document.querySelector<HTMLElement>(selector);
          const box = element?.getBoundingClientRect();
          return element && box
            ? {
                x: box.x,
                y: box.y,
                width: box.width,
                height: box.height,
                style: element.getAttribute("style"),
              }
            : null;
        };
        return {
          canvas: rect(".canvas"),
          toolbar: rect(".image-selection-toolbar"),
          caption: rect(".is-selected .canvas-card-header"),
          image: rect(".is-selected .image-preview"),
          hud: rect(".canvas-hud-actions"),
          navigation: rect(".canvas-top-right"),
        };
      }),
    );
    throw cause;
  }
}

async function expectAboveImage(page: Page, node: Locator): Promise<void> {
  // Near the top of the canvas the row cannot stay above the card without
  // hiding under the titlebar/HUD; there it is flipped below the card. Accept
  // either placement, but require it to clear both top controls so every
  // action stays clickable. Centering, single-row geometry and hit sizes below
  // are unchanged contracts.
  await expect
    .poll(async () => {
      const actions = await toolbar(page).boundingBox();
      const card = await node.locator(".image-preview").boundingBox();
      const caption = await node.locator(".canvas-card-header").boundingBox();
      if (!actions || !card) return false;
      const topEdge = Math.min(card.y, caption?.y ?? card.y);
      const bottomEdge = Math.max(
        card.y + card.height,
        caption ? caption.y + caption.height : card.y + card.height,
      );
      const above = actions.y + actions.height <= topEdge + 1;
      const below = actions.y >= bottomEdge - 1;
      if (!above && !below) return false;
      return toolbar(page).evaluate((element) => {
        const box = element.getBoundingClientRect();
        const overlaps = (selector: string): boolean =>
          [...document.querySelectorAll(selector)].some((control) => {
            const rect = control.getBoundingClientRect();
            return (
              rect.width > 0 &&
              rect.height > 0 &&
              box.left < rect.right &&
              box.right > rect.left &&
              box.top < rect.bottom &&
              box.bottom > rect.top
            );
          });
        // The chat overlay is intentionally allowed to overlap the row (see
        // the last test), so only the topbar and the canvas HUD are checked.
        return (
          !overlaps(".desktop-titlebar, .topbar") && !overlaps(".canvas-hud")
        );
      });
    })
    .toBe(true);
  const actions = (await toolbar(page).boundingBox())!;
  const card = (await node.locator(".image-preview").boundingBox())!;
  const canvas = (await page.getByTestId("infinite-canvas").boundingBox())!;
  const usable = await toolbar(page).evaluate((el) =>
    parseFloat(getComputedStyle(el).getPropertyValue("--canvas-usable-width")),
  );
  const gap = await toolbar(page).evaluate((el) =>
    parseFloat(getComputedStyle(el).getPropertyValue("--kk-space-2")),
  );
  const left = canvas.x + gap / 2;
  const right =
    canvas.x + Math.min(canvas.width, usable || canvas.width) - gap / 2;
  expect(actions.x).toBeCloseTo(
    Math.max(
      left,
      Math.min(
        card.x + (card.width - actions.width) / 2,
        right - actions.width,
      ),
    ),
    0,
  );
  await expect(toolbar(page)).toHaveCSS("overflow-x", "auto");
  expect(
    await toolbar(page).evaluate(
      (el) => el.closest(".canvas") && !el.closest(".canvas-stage"),
    ),
  ).toBe(true);
  for (const button of await toolbar(page).getByRole("button").all()) {
    expect((await button.boundingBox())!.height).toBeCloseTo(44, 0);
    await expect(button).toHaveCSS("font-size", "12px");
  }
}

test("单击参考图片只选中，上方工具栏复用预览重绘对比并可关闭", async ({
  page,
}, testInfo) => {
  await openWorkspace(page);
  const node = page.getByTestId("canvas-node-image");
  await uploadImage(node);
  await page.keyboard.press("Escape");
  await expect(toolbar(page)).toHaveCount(0);
  await expect(node.getByRole("button", { name: "局部重绘" })).toHaveCount(0);
  await selectImage(page, node);
  await expect(page.getByRole("dialog", { name: "预览参考图片" })).toHaveCount(
    0,
  );
  await expectAboveImage(page, node);
  const compare = toolbar(page).getByRole("button", {
    name: "加入对比：blue-hour.png",
  });
  const redrawAndCompare = toolbar(page).getByRole("button", {
    name: /^(局部重绘|加入对比：)/,
  });
  await expect(redrawAndCompare.nth(0)).toHaveAccessibleName("局部重绘");
  await expect(redrawAndCompare.nth(1)).toHaveAccessibleName(
    "加入对比：blue-hour.png",
  );
  await panCanvasToRevealAction(page, compare);
  await compare.click();
  await expect(
    page.getByRole("region", { name: "图片对比选择" }),
  ).toContainText("1/4");
  await expect(node).toHaveClass(/is-selected/);
  const more = toolbar(page).getByRole("button", {
    name: "图片更多操作",
    exact: true,
  });
  await panCanvasToRevealAction(page, more);
  await more.click();
  await page.getByRole("menuitem", { name: "预览", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "预览参考图片" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "关闭素材预览" }).click();
  await panCanvasToRevealAction(
    page,
    toolbar(page).getByRole("button", { name: "局部重绘" }),
  );
  await expect(toolbar(page).getByRole("button", { name: /重绘/ })).toHaveCount(
    1,
  );
  await toolbar(page).getByRole("button", { name: "局部重绘" }).click();
  await expect(page.getByRole("dialog", { name: "局部重绘" })).toBeVisible();
  await page.getByLabel("重绘指令").fill("保留主体，替换背景");
  await expect(
    page.getByRole("button", { name: "开始重绘", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("dialog", { name: "局部重绘" })
    .getByRole("button", { name: "取消", exact: true })
    .click();
  await expect(node.locator(".uploaded-image")).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("selected-reference.png"),
  });
  await page.keyboard.press("Escape");
  await expect(toolbar(page)).toHaveCount(0);
  await selectImage(page, node);
  const canvas = (await page.getByTestId("infinite-canvas").boundingBox())!;
  await page.mouse.click(canvas.x + 12, canvas.y + canvas.height - 140);
  await expect(toolbar(page)).toHaveCount(0);
});

test("键盘工具栏、双击预览与切换卡片保留唯一选择和焦点", async ({ page }) => {
  await openWorkspace(page);
  const first = page.getByTestId("canvas-node-image");
  await uploadImage(first);
  await selectImage(page, first);
  const position = await first.getAttribute("style");
  const toolbarButtons = toolbar(page).getByRole("button");
  await toolbarButtons.first().focus();
  await page.keyboard.press("End");
  await expect(toolbarButtons.last()).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(
    toolbarButtons.nth((await toolbarButtons.count()) - 2),
  ).toBeFocused();
  await expect(first).toHaveAttribute("style", position!);
  await page.keyboard.press("Escape");
  await expect(toolbar(page)).toHaveCount(0);
  await expect(first).toBeFocused();
  await first.locator(".uploaded-image").dblclick();
  await expect(
    page.getByRole("dialog", { name: "预览参考图片" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "关闭素材预览" }).click();
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await addNodeChoice(page, "图片");
  const second = page.getByTestId(/^canvas-node-added-image-/).first();
  await uploadImage(second);
  await second.focus();
  await second.press("Enter");
  await expect(toolbar(page)).toHaveCount(1);
  await expect(first).not.toHaveClass(/is-selected/);
  await first.focus();
  await first.press("Enter");
  await expect(toolbar(page)).toHaveCount(1);
  await expect(second).not.toHaveClass(/is-selected/);
});

test("工具栏随图片拖动和平移移动，缩放不缩小操作命中区", async ({ page }) => {
  await openWorkspace(page);
  await showCanvasNavigation(page);
  const node = page.getByTestId("canvas-node-image");
  await uploadImage(node);
  await selectImage(page, node);
  const beforeNode = await node.getAttribute("style");
  const image = (await node.locator(".uploaded-image").boundingBox())!;
  await page.mouse.move(image.x + 50, image.y + 50);
  await page.mouse.down();
  await page.mouse.move(image.x + 110, image.y + 90, { steps: 8 });
  await page.mouse.up();
  await expect(node).not.toHaveAttribute("style", beforeNode!);
  await expectAboveImage(page, node);
  const before = (await toolbar(page).boundingBox())!;
  const canvas = (await page.getByTestId("infinite-canvas").boundingBox())!;
  await page.mouse.move(canvas.x + 24, canvas.y + 500);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(canvas.x + 84, canvas.y + 530, { steps: 8 });
  await page.mouse.up({ button: "middle" });
  await expect
    .poll(async () => (await toolbar(page).boundingBox())?.x)
    .toBeGreaterThan(before.x);
  await expectAboveImage(page, node);
  for (const percent of ["50%", "100%"]) {
    await page.getByRole("button", { name: "画布缩放" }).click();
    await page
      .getByRole("menuitemradio", { name: percent, exact: true })
      .click();
    await expectAboveImage(page, node);
  }
});

for (const width of [390, 1099, 1920]) {
  test(`图片移到顶部或取消后重新选择时，上方工具栏仍可恢复操作 ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1080 });
    await openWorkspace(page);
    const node = page.getByTestId("canvas-node-image");
    await uploadImage(node);
    await selectImage(page, node);
    const canvas = (await page.getByTestId("infinite-canvas").boundingBox())!;
    const card = (await node.locator(".image-preview").boundingBox())!;
    await page.mouse.move(card.x + 100, card.y + 100);
    await page.mouse.down();
    await page.mouse.move(card.x + 100, canvas.y + 120, { steps: 8 });
    await page.mouse.up();
    await expect(toolbar(page)).toBeVisible();
    await expectAboveImage(page, node);

    await page.keyboard.press("Escape");
    await expect(toolbar(page)).toHaveCount(0);
    const current = (await node.locator(".image-preview").boundingBox())!;
    const delta = canvas.y + 20 - current.y;
    await page.mouse.move(canvas.x + 24, canvas.y + 500);
    await page.mouse.down({ button: "middle" });
    await page.mouse.move(canvas.x + 24, canvas.y + 500 + delta, { steps: 8 });
    await page.mouse.up({ button: "middle" });
    // The narrow-screen HUD can cover the card after the deliberate pan.
    // Recover through the card's keyboard contract instead of forcing a click
    // through another interactive control.
    await node.focus();
    await node.press("Enter");
    await expect(node).toHaveClass(/is-selected/);
    await expectAboveImage(page, node);
  });
}

for (const width of [390, 1099, 1920]) {
  test(`图片选择工具栏在 ${width} 保持卡片对齐且全部操作可达`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1080 });
    await openWorkspace(page);
    await showCanvasNavigation(page);
    const node = page.getByTestId("canvas-node-image");
    await uploadImage(node);
    await page.getByRole("button", { name: "小地图", exact: true }).click();
    await page
      .getByRole("button", { name: "定位 blue-hour.png", exact: true })
      .click();
    await expect(toolbar(page)).toBeVisible();
    await expectAboveImage(page, node);
    await expect(
      toolbar(page).getByRole("button", { name: "局部重绘" }),
    ).toBeInViewport();
    for (const name of ["裁切", "局部重绘", "图片更多操作"]) {
      const button = toolbar(page).getByRole("button", { name, exact: true });
      await button.scrollIntoViewIfNeeded();
      await expect(button).toBeInViewport();
      await expect
        .poll(() =>
          button.evaluate((el) => {
            const box = el.getBoundingClientRect();
            return el.contains(
              document.elementFromPoint(
                box.x + box.width / 2,
                box.y + box.height / 2,
              ),
            );
          }),
        )
        .toBe(true);
    }
    await node.focus();
    await page.keyboard.press("Escape");
    await expect(toolbar(page)).toHaveCount(0);
    await node.press("Enter");
    await expect(toolbar(page)).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath(`reference-${width}.png`),
    });
    await expect(
      page.locator('[data-runtime-entry="src/main.tsx"]'),
    ).toHaveAttribute("data-runtime-mode", "production");
    expect(new URL(page.url()).origin).toBe(productionOrigin);
    await testInfo.attach("runtime", {
      body: JSON.stringify(
        await page.evaluate(() => ({
          url: location.href,
          scripts: [...document.scripts]
            .map((script) => script.src)
            .filter(Boolean),
          styles: [...document.styleSheets]
            .map((sheet) => sheet.href)
            .filter(Boolean),
        })),
      ),
      contentType: "application/json",
    });
  });
}

test("图片平移到会话区域后工具栏仍可命中", async ({ page }, testInfo) => {
  await openWorkspace(page);
  const node = page.getByTestId("canvas-node-image");
  await uploadImage(node);
  await selectImage(page, node);
  const canvas = (await page.getByTestId("infinite-canvas").boundingBox())!;
  const chat = (await page.locator(".conversation-panel").boundingBox())!;
  const card = (await node.locator(".image-preview").boundingBox())!;
  const delta = chat.x + 40 - (card.x + card.width / 2);
  await page.mouse.move(canvas.x + 24, canvas.y + 500);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(canvas.x + 24 + delta, canvas.y + 500, { steps: 8 });
  await page.mouse.up({ button: "middle" });
  await expectAboveImage(page, node);
  expect(
    await toolbar(page).evaluate((element) => {
      const box = element.getBoundingClientRect();
      const hit = document.elementFromPoint(
        box.x + box.width / 2,
        box.y + box.height / 2,
      );
      return element.contains(hit);
    }),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("toolbar-beside-chat.png"),
  });
});

test("图片主工具直接打开裁切，更多菜单通过键盘进入增强与标签", async ({
  page,
}, testInfo) => {
  await openWorkspace(page);
  const node = page.getByTestId("canvas-node-image");
  await uploadImage(node);
  await selectImage(page, node);
  const bar = toolbar(page);
  const crop = bar.getByRole("button", { name: "裁切", exact: true });
  const more = bar.getByRole("button", { name: "图片更多操作" });
  await panCanvasToRevealAction(page, crop);
  await crop.click();
  const cropDialog = page.getByRole("dialog", { name: "裁切", exact: true });
  await expect(
    cropDialog.getByRole("region", { name: "裁切设置" }),
  ).toBeVisible();
  await expect(
    cropDialog.getByRole("textbox", { name: "重绘指令" }),
  ).toHaveCount(0);
  await cropDialog.getByRole("button", { name: "取消", exact: true }).click();
  await expect(cropDialog).toHaveCount(0);
  await expect(crop).toBeFocused();
  await expect(node).toHaveClass(/is-selected/);
  await expect(
    bar.getByRole("button", { name: "扩图", exact: true }),
  ).toHaveCount(0);
  await panCanvasToRevealAction(page, more);
  await more.click();
  const menu = page.getByRole("menu", { name: "卡片菜单：blue-hour.png" });
  const enhance = menu.getByRole("menuitem", { name: "高清增强", exact: true });
  await expect(
    menu.getByRole("menuitem", { name: "预览", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    menu.getByRole("menuitem", { name: "喜欢", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(enhance).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath("image-card-menu.png") });
  await page.keyboard.press("ArrowDown");
  await expect(
    menu.getByRole("menuitem", { name: "扩图", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(enhance).toBeFocused();
  await page.keyboard.press("Enter");
  const upscale = page.getByRole("dialog", { name: "高清增强", exact: true });
  await expect(
    upscale.getByRole("button", {
      name: "高清增强",
      pressed: true,
    }),
  ).toBeVisible();
  await upscale.getByRole("button", { name: "关闭图片编辑" }).click();
  await expect(more).toBeFocused();
  await more.click();
  await menu.getByRole("menuitem", { name: "编辑标签" }).click();
  const tags = page.getByRole("dialog", { name: "编辑标签" });
  await expect(tags).toBeVisible();
  await tags.getByRole("button", { name: "关闭标签编辑" }).click();
  await expect(tags).toHaveCount(0);
  await expect(more).toBeFocused();
});
