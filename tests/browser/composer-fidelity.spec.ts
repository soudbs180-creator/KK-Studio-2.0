import { expect, test } from "@playwright/test";
import { openWorkspace, waitForConversationPanelSettled } from "./helpers";

test("图片编辑器展开后仍在卡片下方，输入区不覆盖底部控件", async ({ page }) => {
  await openWorkspace(page);
  await expect(page.getByTestId("image-composer")).toHaveCount(0);
  const card = page.getByTestId("canvas-node-image");
  const previewBody = card.locator(".image-preview");
  await expect(previewBody).toHaveCSS("width", "320px");
  await expect(previewBody).toHaveCSS("height", "180px");
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    card.getByRole("button", { name: "上传图片", exact: true }).click(),
  ]);
  await chooser.setFiles({
    name: "canvas-reference.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXfgAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  const image = previewBody.getByRole("img", { name: "参考图片" });
  await expect(image).toBeVisible();
  await expect(previewBody).toHaveCSS("width", "520px");
  await expect(previewBody).toHaveCSS("height", "220px");
  await image.click();
  await page.getByRole("button", { name: "展开提示词", exact: true }).click();
  const geometry = await page.evaluate(() => {
    const bounds = (selector: string) => {
      const { y, height } = document
        .querySelector(selector)!
        .getBoundingClientRect();
      return { y, height };
    };
    return {
      preview: bounds(".image-preview"),
      composer: bounds('[data-testid="image-composer"]'),
      input: bounds('[aria-label="图片提示词"]'),
      controls: bounds(".creation-controls"),
      controlHeight: getComputedStyle(
        document.querySelector(".creation-controls")!,
      ).height,
      reservedBottom: getComputedStyle(
        document.querySelector('[aria-label="图片提示词"]')!,
      ).bottom,
    };
  });
  await test.info().attach("composer-geometry.json", {
    body: JSON.stringify(geometry),
    contentType: "application/json",
  });
  const { preview, composer, input, controls } = geometry;
  expect(composer.y).toBeGreaterThanOrEqual(preview.y + preview.height + 9);
  expect(input.y + input.height).toBeLessThanOrEqual(controls.y - 8);
  await page.getByTestId("image-composer").evaluate(async (node) => {
    await Promise.all(
      node
        .getAnimations({ subtree: true })
        .map((animation) => animation.finished),
    );
  });
  const settledGap = await page.evaluate(() => {
    const input = document
      .querySelector('[aria-label="图片提示词"]')!
      .getBoundingClientRect();
    const controls = document
      .querySelector(".creation-controls")!
      .getBoundingClientRect();
    return controls.top - input.bottom;
  });
  expect(settledGap).toBeGreaterThanOrEqual(8);
});

test("菜单 Escape 先收起菜单，再次 Escape 收起编辑器并保留草稿", async ({
  page,
}) => {
  await openWorkspace(page);
  await page.getByTestId("canvas-node-image").press("Enter");
  await page.getByLabel("图片提示词").fill("切换时保留内容");
  await page.getByRole("button", { name: "画布模型", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu", { name: "选择模型" })).toHaveCount(0);
  await expect(page.getByTestId("image-composer")).toBeVisible();
  await page.getByLabel("图片提示词").focus();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("image-composer")).toHaveCount(0);
  await page.getByTestId("canvas-node-image").press("Enter");
  await expect(page.getByLabel("图片提示词")).toHaveValue("切换时保留内容");
  await page.getByTestId("image-composer").screenshot({
    path: test.info().outputPath("runtime/image-composer-refined.png"),
  });
});

test("平板会话分栏时画布控件左移且标题和输入控件尺寸稳定", async ({ page }) => {
  await page.setViewportSize({ width: 1071, height: 698 });
  await openWorkspace(page);
  const reopenBox = await page
    .getByRole("button", { name: "打开对话", exact: true })
    .boundingBox();
  await page.getByRole("button", { name: "打开对话", exact: true }).click();
  await expect(page.locator(".conversation-panel")).toBeVisible();
  await waitForConversationPanelSettled(page);
  await expect(page.locator(".canvas-toolbar")).toBeVisible();
  await expect(page.getByTestId("infinite-canvas")).not.toHaveAttribute(
    "inert",
  );
  expect((await page.locator(".conversation-panel").boundingBox())!.width).toBe(
    400,
  );
  const split = await page.evaluate(() => {
    const rect = (selector: string) => {
      const box = document
        .querySelector<HTMLElement>(selector)!
        .getBoundingClientRect();
      return {
        left: box.left,
        right: box.right,
        top: box.top,
        height: box.height,
      };
    };
    return {
      canvas: rect(".canvas"),
      navigation: rect(".canvas-top-right"),
      toolbar: rect(".canvas-toolbar"),
      sidebarToggle: rect(".sidebar-toggle"),
      panel: rect(".conversation-panel"),
    };
  });
  expect(split.navigation.right).toBeLessThanOrEqual(split.panel.left - 8);
  expect(split.toolbar.right).toBeLessThanOrEqual(split.panel.left - 8);
  expect(split.canvas.right).toBeCloseTo(split.panel.left, 0);
  expect(split.sidebarToggle.height).toBe(32);
  expect(split.sidebarToggle.top).toBe(split.canvas.top + 26);
  expect(split.navigation.top).toBe(split.canvas.top + 32);
  const headerButtons = await page
    .locator(
      ".conversation-header-actions > button, .conversation-header-more > summary",
    )
    .evaluateAll((buttons) =>
      buttons.map((button) => {
        const rect = button.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      }),
    );
  expect(headerButtons).toEqual([
    { width: 32, height: 32 },
    { width: 32, height: 32 },
    { width: 32, height: 32 },
    { width: 32, height: 32 },
  ]);
  const panelBox = await page.locator(".conversation-panel").boundingBox();
  const closeBox = await page
    .getByRole("button", { name: "收起对话", exact: true })
    .boundingBox();
  const headerRow = (await page
    .locator(".conversation-header-row")
    .boundingBox())!;
  expect(closeBox!.x + closeBox!.width).toBeCloseTo(
    headerRow.x + headerRow.width,
    1,
  );
  expect(closeBox!.y + closeBox!.height / 2).toBeCloseTo(
    headerRow.y + headerRow.height / 2,
    1,
  );
  expect(reopenBox!.width).toBe(44);
  expect(closeBox!.x + closeBox!.width).toBeLessThan(
    panelBox!.x + panelBox!.width,
  );
  const composer = page.locator(".chat-composer > .composer-toolbar");
  const composerBox = await composer.boundingBox();
  const controls = await composer.locator(":scope > *").evaluateAll((items) =>
    items.map((item) => {
      const rect = item.getBoundingClientRect();
      return { right: rect.right, bottom: rect.bottom };
    }),
  );
  expect(Math.max(...controls.map((item) => item.right))).toBeLessThanOrEqual(
    composerBox!.x + composerBox!.width,
  );
  expect(Math.max(...controls.map((item) => item.bottom))).toBeLessThanOrEqual(
    composerBox!.y + composerBox!.height,
  );
  await expect(
    page.getByRole("button", { name: "模型", exact: true }),
  ).toHaveCSS("height", "44px");
  const headerIcons = await page
    .locator(
      ".conversation-header-actions > button img, .conversation-header-actions > button svg, .conversation-header-more > summary svg",
    )
    .evaluateAll((icons) =>
      icons.map((icon) => {
        const rect = icon.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      }),
    );
  expect(headerIcons).toEqual([
    { width: 16, height: 16 },
    { width: 16, height: 16 },
    { width: 16, height: 16 },
    { width: 16, height: 16 },
  ]);
  const composerIcons = await page
    .locator(
      ".chat-composer .composer-toolbar > button :is(img:not(.composer-plus-arm), svg), .chat-composer .chat-model-picker-wrap > button :is(img, svg), .chat-composer .chat-resource-picker > button :is(img, svg), .chat-composer .composer-trailing-actions > button :is(img:not(.composer-plus-arm), svg)",
    )
    .evaluateAll((icons) =>
      icons.map((icon) => {
        const rect = icon.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      }),
    );
  expect(composerIcons).toEqual([
    { width: 28, height: 28 },
    { width: 16, height: 16 },
    { width: 16, height: 16 },
    { width: 16, height: 16 },
    { width: 28, height: 28 },
  ]);
});

test("桌面会话入口使用关闭态图标并从右侧滑入，不挤动地图导航", async ({
  page,
}) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "收起对话", exact: true }).click();
  await expect(page.getByRole("group", { name: "画布导航" })).toBeVisible();

  await expect(page.locator(".conversation-panel")).toBeHidden();
  await expect
    .poll(
      async () => (await page.locator(".canvas-top-right").boundingBox())!.x,
    )
    .toBe(1559);
  const before = await page.evaluate(() => {
    const rect = (selector: string) => {
      const element = document.querySelector<HTMLElement>(selector);
      const box = element?.getBoundingClientRect();
      return box
        ? { x: box.x, y: box.y, width: box.width, height: box.height }
        : null;
    };
    const image = document.querySelector<HTMLElement>(".chat-reopen .ui-icon");
    const imageBox = image?.getBoundingClientRect();
    return {
      canvas: rect(".canvas"),
      navigation: rect(".canvas-top-right"),
      map: rect(".canvas-map-trigger"),
      toolbar: rect(".canvas-toolbar"),
      reopen: rect(".chat-reopen"),
      icon: imageBox
        ? {
            x: imageBox.x,
            y: imageBox.y,
            width: imageBox.width,
            height: imageBox.height,
          }
        : null,
      source: image?.getAttribute("src"),
      scrollLeft:
        document.querySelector<HTMLElement>(".workspace-content")?.scrollLeft,
    };
  });
  expect(before.navigation!.x).toBeCloseTo(1559, 1);
  expect(before.navigation!.y).toBe(before.canvas!.y + 32);
  expect(before.map).not.toBeNull();
  expect(before.map!.width).toBe(76);
  expect(before.map!.x + before.map!.width).toBeCloseTo(
    before.navigation!.x + before.navigation!.width - 2,
    1,
  );
  // Pen expanded rail is 292 (previously 220): the centered toolbar moves 36.
  expect(before.toolbar!.x).toBe(962);
  expect(before.toolbar!.y + before.toolbar!.height).toBeCloseTo(
    before.canvas!.y + before.canvas!.height - 12,
    0,
  );
  expect(before.reopen).toEqual({
    x: 1848,
    y: before.navigation!.y - 4,
    width: 44,
    height: 44,
  });
  expect(before.icon).toEqual({
    x: 1856,
    y: before.reopen!.y + 8,
    width: 28,
    height: 28,
  });
  expect(before.icon).not.toBeNull();
  expect(before.scrollLeft).toBe(0);

  // Freeze the actual CSS animation when React reveals the panel. Sampling
  // after a cross-process click can miss most of a 220ms animation on a busy
  // worker; checking fixed timeline positions retains the geometry contract.
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const panel = document.querySelector(".conversation-panel");
      const animation = panel
        ?.getAnimations()
        .find(
          (animation) =>
            "animationName" in animation &&
            (animation as CSSAnimation).animationName ===
              "conversation-panel-enter",
        );
      if (!animation) return;
      animation.pause();
      animation.currentTime = 0;
      observer.disconnect();
    });
    observer.observe(document.querySelector(".workspace-content")!, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
  });
  await page.getByRole("button", { name: "打开对话", exact: true }).click();
  const samples = await page.evaluate(async () => {
    const panel = document.querySelector<HTMLElement>(".conversation-panel")!;
    const toolbar = document.querySelector<HTMLElement>(".canvas-toolbar")!;
    const animation = panel
      .getAnimations()
      .find(
        (animation) =>
          "animationName" in animation &&
          (animation as CSSAnimation).animationName ===
            "conversation-panel-enter",
      );
    if (!animation || animation.playState !== "paused")
      throw new Error("Expected the real panel entry animation");
    const duration = animation.effect?.getComputedTiming().duration;
    if (typeof duration !== "number" || duration <= 0)
      throw new Error("Expected a nonzero animation duration");
    const result = [];
    for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
      animation.currentTime = duration * fraction;
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      const panelBox = panel.getBoundingClientRect();
      result.push({
        x: panelBox.x,
        y: panelBox.y,
        toolbarX: toolbar.getBoundingClientRect().x,
      });
    }
    animation.finish();
    return result;
  });
  expect(samples.length).toBe(5);
  expect(Math.max(...samples.map((sample) => sample.x))).toBeGreaterThan(
    Math.min(...samples.map((sample) => sample.x)) + 100,
  );
  expect(samples.at(-1)!.x).toBeCloseTo(1432, 0);
  expect(
    samples.every((sample) => Math.abs(sample.y - before.canvas!.y - 16) < 1),
  ).toBe(true);
  expect(samples.every((sample) => Math.abs(sample.toolbarX - 718) < 1)).toBe(
    true,
  );
  await expect(page.locator(".canvas-top-right")).toBeVisible();
  const openNavigation = await page.locator(".canvas-top-right").boundingBox();
  const openMap = await page.locator(".canvas-map-trigger").boundingBox();
  const openPanel = await page.locator(".conversation-panel").boundingBox();
  expect(openNavigation).toMatchObject({
    x: 1123,
    y: before.canvas!.y + 32,
    width: 281,
    height: 36,
  });
  expect(openNavigation!.x + openNavigation!.width).toBeLessThanOrEqual(
    openPanel!.x - 10,
  );
  expect(openMap!.x + openMap!.width).toBeCloseTo(
    openNavigation!.x + openNavigation!.width - 2,
    1,
  );
  await expect(page.locator(".conversation-panel")).toHaveCSS(
    "animation-name",
    "conversation-panel-enter",
  );
  const minimap = page.getByRole("button", { name: "小地图", exact: true });
  await minimap.click();
  await expect(page.locator(".canvas-minimap")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".canvas-minimap")).toHaveCount(0);
  await expect(minimap).toBeFocused();
  await minimap.click();
  const marker = page.getByRole("button", { name: "定位 图片创建卡片" });
  const nearby = await marker.evaluate((button) => {
    const marker = button.getBoundingClientRect();
    const surface = button.parentElement!;
    const x = marker.x + marker.width / 2;
    const y = marker.y + marker.height / 2;
    return [
      { x, y: marker.bottom + 3 },
      { x, y: marker.top - 3 },
      { x: marker.right + 3, y },
      { x: marker.left - 3, y },
    ].find(
      (point) =>
        Math.abs(point.x - x) < 22 &&
        Math.abs(point.y - y) < 22 &&
        document.elementFromPoint(point.x, point.y) === surface,
    );
  });
  expect(nearby).toBeDefined();
  await page.mouse.click(nearby!.x, nearby!.y);
  await expect(page.locator(".canvas-minimap")).toHaveCount(0);
  await expect(page.getByTestId("image-composer")).toBeVisible();
});
