import { expect, test } from "@playwright/test";
import { addNodeChoice } from "../support/addNodeChoice.mjs";
import {
  openWorkspace,
  showCanvasNavigation,
  uploadCanvasMedia,
} from "./helpers";

test("Pen 04 创作工作台整页，载入主视觉与连线后保持画布和对话层级", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.goto("/");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();

  const canvas = page.getByTestId("infinite-canvas");
  const panel = page.locator('.conversation-panel[data-pencil-node="C5yCOp"]');
  const toolbar = page.getByRole("toolbar", { name: "画布工具", exact: true });
  const add = toolbar.getByRole("button", { name: "添加资源", exact: true });
  const chatInput = panel.getByRole("textbox", { name: "对话内容" });
  const chatComposer = panel.locator(".chat-composer");
  const attach = panel.getByRole("button", { name: "添加对话素材" });
  await expect(panel).toHaveCSS("width", "472px");
  await expect(page.locator(".workspace-content")).toHaveCSS(
    "border-width",
    "0px",
  );
  await expect(chatComposer).toHaveCSS("height", "132px");
  await expect(panel.locator('[data-pencil-node="VEpGo"] button')).toHaveCount(
    3,
  );
  await expect(
    panel.getByText("Astra 视觉调研助手", { exact: true }),
  ).toHaveCount(0);
  await expect
    .poll(async () => {
      const stage = (await canvas.boundingBox())!;
      const chat = (await panel.boundingBox())!;
      const dock = (await toolbar.boundingBox())!;
      const input = (await chatComposer.boundingBox())!;
      return [
        stage.x,
        chat.x,
        chat.y - stage.y,
        stage.y + stage.height - (chat.y + chat.height),
        dock.x,
        dock.height,
        chat.y + chat.height - (input.y + input.height),
      ].map(Math.round);
    })
    .toEqual([72, 952, 16, 16, 368, 52, 16]);

  await attach.click();
  const referenceMenu = panel.getByRole("dialog", { name: "添加参考来源" });
  await expect(
    referenceMenu.getByRole("button", { name: "从当前画布归档选择" }),
  ).toBeDisabled();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    referenceMenu.getByRole("button", { name: "选择本地文件" }).click(),
  ]);
  await chooser.setFiles([]);
  await expect(referenceMenu).toHaveCount(0);
  await chatInput.fill("保留这段创作方向\n/visual-research");
  await chatInput.press("End");
  await page.getByText("视觉调研模板", { exact: true }).click();
  await expect(chatInput).toHaveValue(
    /保留这段创作方向[\s\S]+请作为 Astra 视觉调研助手/,
  );
  await chatInput.fill("");

  await add.click();
  await addNodeChoice(page, "图片");
  const mainImage = canvas.getByTestId(/^canvas-node-added-image-/).first();
  await uploadCanvasMedia(mainImage, "image");
  await mainImage.locator(".uploaded-image").click();
  const imageComposer = page.getByTestId("image-composer");
  await expect(imageComposer).toHaveCSS("width", "652px");
  await expect(
    panel.getByRole("combobox", { name: "引用画布图片" }),
  ).toHaveCount(0);
  await expect(panel.getByRole("region", { name: "参考图替换" })).toHaveCount(
    0,
  );
  await page.screenshot({
    path: testInfo.outputPath("workspace-selected-image.png"),
  });

  for (const kind of ["视频", "图片", "音频"]) {
    await mainImage.locator(".node-add-follow").press("Enter");
    await page
      .getByRole("menu", { name: "新增下游卡片" })
      .getByRole("menuitem", { name: kind, exact: true })
      .click();
    await expect(page.getByRole("menu", { name: "新增下游卡片" })).toHaveCount(
      0,
    );
  }
  const video = page.getByTestId(/^canvas-node-added-video-/).last();
  await uploadCanvasMedia(video, "video");
  await showCanvasNavigation(page);
  await page.locator(".canvas-zoom-trigger").click();
  await page.getByRole("menuitem", { name: /^适应视图/ }).click();
  await expect(canvas.locator("[data-canvas-node]")).toHaveCount(4);
  await expect(canvas.locator('[data-testid^="connector-"]')).toHaveCount(3);
  await expect
    .poll(async () => {
      const stage = (await canvas.boundingBox())!;
      const chat = (await panel.boundingBox())!;
      return canvas.locator("[data-canvas-node]").evaluateAll(
        (nodes, limits) =>
          nodes.every((node) => {
            const box = node.getBoundingClientRect();
            return (
              box.left >= limits.left &&
              box.right <= limits.right &&
              box.top >= limits.top &&
              box.bottom <= limits.bottom
            );
          }),
        {
          left: stage.x,
          right: chat.x,
          top: stage.y,
          bottom: stage.y + stage.height,
        },
      );
    })
    .toBe(true);
  await page.locator(".canvas-zoom-trigger").click();
  await page.getByRole("menuitemradio", { name: "50%", exact: true }).click();
  const stage = (await canvas.boundingBox())!;
  const graphPositions = [
    [mainImage, 376, 150],
    [canvas.getByTestId(/^canvas-node-added-image-/).last(), 668, 96],
    [video, 668, 552],
    [canvas.getByTestId(/^canvas-node-added-audio-/), 92, 594],
  ] as const;
  for (const [node, x, y] of graphPositions) {
    const origin = (await node.boundingBox())!;
    const header = (await node.locator(".canvas-card-header").boundingBox())!;
    const start = {
      x: header.x + header.width / 2,
      y: header.y + header.height / 2,
    };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(
      start.x + x - origin.x,
      start.y + stage.y + y - origin.y,
      { steps: 8 },
    );
    await page.mouse.up();
  }
  await mainImage.locator(".uploaded-image").click();
  await expect(imageComposer).toBeVisible();
  await expect
    .poll(async () => {
      const image = (await mainImage.locator(".uploaded-image").boundingBox())!;
      const actions = (await page
        .getByRole("toolbar", { name: /^图片操作：/ })
        .boundingBox())!;
      return (
        Math.abs(actions.width - image.width) <= 1 &&
        actions.y + actions.height <= image.y
      );
    })
    .toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("workspace-connected-graph.png"),
  });
});

test("Pen 画布输入保持屏幕尺寸，缩放与响应式切换不丢草稿", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openWorkspace(page);
  await page.getByRole("button", { name: "收起侧边栏", exact: true }).click();
  await showCanvasNavigation(page);
  await page.getByTestId("canvas-node-image").click();
  const composer = page.getByTestId("image-composer");
  const input = composer.getByRole("textbox", { name: "图片提示词" });
  await expect(composer).toHaveClass(/canvas-composer-screen/);
  await expect(
    page.locator(".canvas-stage .canvas-composer-screen"),
  ).toHaveCount(0);
  const media = page.getByTestId("canvas-node-image").locator(".image-preview");
  const header = page
    .getByTestId("canvas-node-image")
    .locator(".canvas-card-header");
  const start = (await header.boundingBox())!;
  const usableCenter = await page
    .getByTestId("infinite-canvas")
    .evaluate((canvas) => {
      const bounds = canvas.getBoundingClientRect();
      const usable = parseFloat(
        canvas.style.getPropertyValue("--canvas-usable-width"),
      );
      return bounds.x + usable / 2;
    });
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(usableCenter, start.y + start.height / 2 + 20, {
    steps: 8,
  });
  await page.mouse.up();
  await expect
    .poll(async () => {
      const card = (await media.boundingBox())!;
      const editor = (await composer.boundingBox())!;
      return {
        center: Math.round(
          editor.x + editor.width / 2 - card.x - card.width / 2,
        ),
        gap: Math.round(editor.y - card.y - card.height),
      };
    })
    .toEqual({ center: 0, gap: 12 });
  await input.fill("保留在原图片节点的缩放草稿");
  const cardWidths: number[] = [];
  for (const zoom of ["50%", "100%", "200%"]) {
    await page.locator(".canvas-zoom-trigger").click();
    await page.getByRole("menuitemradio", { name: zoom, exact: true }).click();
    await expect(composer).toHaveCSS("width", "652px");
    await expect(input).toHaveCSS("height", "80px");
    await expect(input).toHaveCSS("font-size", "16px");
    await expect(input).toHaveValue("保留在原图片节点的缩放草稿");
    if (zoom === "100%") {
      await page.screenshot({
        path: testInfo.outputPath("workspace-1440-card-composer.png"),
        animations: "disabled",
      });
    }
    cardWidths.push(
      (await page.getByTestId("canvas-node-image").boundingBox())!.width,
    );
  }
  expect(cardWidths[1] / cardWidths[0]).toBeCloseTo(2, 1);
  expect(cardWidths[2] / cardWidths[1]).toBeCloseTo(2, 1);
  await input.click();
  await expect(input).toBeFocused();
  await page.setViewportSize({ width: 390, height: 900 });
  await expect(composer).toHaveCSS("width", "358px");
  await expect(input).toHaveCSS("height", "56px");
  await expect(input).toHaveValue("保留在原图片节点的缩放草稿");
  const narrowBox = (await composer.boundingBox())!;
  expect(narrowBox.x).toBeGreaterThanOrEqual(0);
  expect(narrowBox.x + narrowBox.width).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(composer).toHaveCSS("width", "652px");
  await expect(input).toHaveValue("保留在原图片节点的缩放草稿");
});

test("短桌面窗口的输入框在卡片与底栏之间滚动", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await page.getByRole("menuitem", { name: "图片", exact: true }).click();
  const card = page.getByTestId(/^canvas-node-added-image-/);
  const editor = page.getByTestId("image-composer");
  const toolbar = page.getByRole("toolbar", { name: "画布工具", exact: true });
  await expect(editor).toHaveCSS("width", "652px");
  await editor
    .getByRole("textbox", { name: "图片提示词" })
    .fill("短窗口里的长草稿\n".repeat(16));
  await editor.getByRole("button", { name: "展开提示词", exact: true }).click();
  await expect
    .poll(async () => {
      const node = (await card.boundingBox())!;
      const input = (await editor.boundingBox())!;
      const tools = (await toolbar.boundingBox())!;
      return {
        gap: Math.round(input.y - node.y - node.height),
        clearsTools: input.y + input.height <= tools.y,
        scrolls: await editor.evaluate(
          (element) => element.scrollHeight > element.clientHeight,
        ),
      };
    })
    .toEqual({ gap: 12, clearsTools: true, scrolls: true });
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 320, height: 568 },
]) {
  test(`窄窗整页 ${viewport.width} 的卡片与输入同屏，切换对话保留草稿`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "主导航", exact: true });
    await nav.getByRole("button", { name: "项目库", exact: true }).click();
    await page.getByRole("button", { name: "新建项目", exact: true }).click();
    await page.getByRole("button", { name: "添加资源", exact: true }).click();
    await page.getByRole("menuitem", { name: "图片", exact: true }).click();
    const card = page
      .getByTestId(/^canvas-node-added-image-/)
      .locator(".image-preview");
    const editor = page.getByTestId("image-composer");
    const prompt = editor.getByRole("textbox", { name: "图片提示词" });
    const toolbar = page.getByRole("toolbar", {
      name: "画布工具",
      exact: true,
    });
    const geometry = async () => {
      const node = (await card.boundingBox())!;
      const input = (await editor.boundingBox())!;
      const tools = (await toolbar.boundingBox())!;
      const navigation = (await nav.boundingBox())!;
      return {
        inputClearsCard: node.y + node.height <= input.y - 8,
        toolbarGap: Math.round(tools.y - input.y - input.height),
        navClearsTools: navigation.y >= tools.y + tools.height,
      };
    };
    await expect.poll(geometry).toEqual({
      inputClearsCard: true,
      toolbarGap: 16,
      navClearsTools: true,
    });
    await prompt.fill("窄窗画布的草稿");
    await page.getByRole("button", { name: "画布缩放", exact: true }).click();
    await page.getByRole("menuitemradio", { name: "50%", exact: true }).click();
    await expect.poll(geometry).toEqual({
      inputClearsCard: true,
      toolbarGap: 16,
      navClearsTools: true,
    });
    await page.screenshot({
      path: testInfo.outputPath("窄窗整页.png"),
      animations: "disabled",
    });
    await nav.getByRole("button", { name: "对话", exact: true }).click();
    await expect(
      page.getByRole("textbox", { name: "对话内容", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "收起对话", exact: true }).click();
    await expect(prompt).toHaveValue("窄窗画布的草稿");
  });
}

test("Pen 添加菜单使用整行命中，悬停与键盘关闭不改变行高", async ({ page }) => {
  await openWorkspace(page);
  const trigger = page.getByRole("button", { name: "添加资源", exact: true });
  await trigger.click();
  const menu = page.getByRole("menu", { name: "添加节点", exact: true });
  const textRow = menu.getByRole("menuitem", { name: "文本", exact: true });
  await expect(menu).toHaveCSS("width", "360px");
  await expect(textRow).toBeFocused();
  await expect(textRow).toHaveCSS("height", "72px");
  await expect(textRow.locator("strong")).toHaveCSS("font-size", "20px");
  await expect(textRow.locator("strong")).toHaveCSS("font-weight", "600");
  await expect(textRow).toHaveCSS("border-radius", "12px");
  await expect(textRow.locator(".add-node-icon-box svg")).toHaveCSS(
    "width",
    "28px",
  );
  await expect(textRow.locator("small")).toHaveCSS("font-size", "18px");
  await expect(textRow.locator(".add-node-icon-box")).toHaveCSS(
    "width",
    "48px",
  );
  await menu.getByRole("menuitem", { name: "图片", exact: true }).hover();
  await expect(textRow).toHaveCSS("height", "72px");
  await menu.press("ArrowDown");
  await expect(
    menu.getByRole("menuitem", { name: "表格", exact: true }),
  ).toBeFocused();
  await menu.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.setViewportSize({ width: 390, height: 600 });
  await trigger.click();
  const box = (await menu.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(600);
});

test("添加菜单单击或回车直接创建所选节点", async ({ page }) => {
  await openWorkspace(page);
  const trigger = page.getByRole("button", { name: "添加资源", exact: true });
  await trigger.click();
  const menu = page.getByRole("menu", { name: "添加节点", exact: true });
  const imageRow = menu.getByRole("menuitem", { name: "图片", exact: true });
  await imageRow.click();
  await expect(menu).toHaveCount(0);
  await expect(page.getByTestId(/^canvas-node-added-image-/)).toHaveCount(1);
  await expect(page.getByTestId(/^canvas-node-added-video-/)).toHaveCount(0);
  await trigger.click();
  await imageRow.focus();
  await expect(imageRow).toHaveCSS("height", "72px");
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(page.getByTestId(/^canvas-node-added-image-/)).toHaveCount(2);
  await expect(page.getByTestId(/^canvas-node-added-video-/)).toHaveCount(0);
});

test("桌面底栏保持最新Frame锚点，窄屏适配且控件不互相覆盖", async ({
  page,
}) => {
  await openWorkspace(page);
  const checkLayout = async (state: string): Promise<void> => {
    await expect
      .poll(() =>
        page.evaluate(() => {
          const canvas = document.querySelector<HTMLElement>(".canvas")!;
          const c = canvas.getBoundingClientRect();
          const surface = c.width / canvas.offsetWidth;
          const chat = document
            .querySelector(".conversation-panel")
            ?.getBoundingClientRect();
          const usable =
            chat && chat.width > 0 && window.innerWidth > 1200
              ? Math.min(
                  canvas.clientWidth,
                  (chat.left - c.left) / surface - canvas.clientLeft,
                )
              : canvas.clientWidth;
          const toolbar =
            document.querySelector<HTMLElement>(".canvas-toolbar")!;
          const t = toolbar.getBoundingClientRect();
          // The toolbar centers in the usable canvas; compact chat overlays it.
          const expected = c.x + (canvas.clientLeft + usable / 2) * surface;
          return Math.abs(t.x + t.width / 2 - expected);
        }),
      )
      .toBeLessThan(1);
    const collisions = await page.evaluate(() => {
      const boxes = [
        ".task-button",
        ".demo-library-trigger",
        ".canvas-top-right",
        ".chat-reopen",
      ]
        .map((s) => ({
          name: s,
          rect: document.querySelector(s)?.getBoundingClientRect(),
        }))
        .filter((b): b is { name: string; rect: DOMRect } =>
          Boolean(b.rect && b.rect.width > 0),
        );
      return boxes.flatMap((a, i) =>
        boxes
          .slice(i + 1)
          .filter(
            (b) =>
              Math.min(a.rect.right, b.rect.right) >
                Math.max(a.rect.left, b.rect.left) &&
              Math.min(a.rect.bottom, b.rect.bottom) >
                Math.max(a.rect.top, b.rect.top),
          )
          .map((b) => `${a.name} / ${b.name}`),
      );
    });
    expect(collisions, state).toEqual([]);
  };
  for (const width of [1920, 1440, 1024, 801, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await checkLayout(`viewport ${width}`);
  }
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.getByRole("button", { name: "收起对话", exact: true }).click();
  await checkLayout("chat closed");
  await page.getByRole("button", { name: "收起侧边栏", exact: true }).click();
  await checkLayout("sidebar collapsed");
  await page.getByRole("button", { name: "打开对话", exact: true }).click();
  await checkLayout("chat reopened");
  await page.getByRole("button", { name: "展开侧边栏", exact: true }).click();
  await checkLayout("sidebar expanded");
});

test("缩放和窄屏命中尺寸变化后，加号与删线按钮仍对齐连接位置", async ({
  page,
}) => {
  await openWorkspace(page);
  await showCanvasNavigation(page);
  for (const width of [1920, 390]) {
    await page.setViewportSize({ width, height: 900 });
    // Fit the new layout after the responsive shell has applied the resize.
    await expect(page.locator("[data-responsive-surface]")).toHaveAttribute(
      "data-responsive-surface",
      width > 1200 ? "desktop" : "tablet",
    );
    await page.getByRole("region", { name: "无限画布" }).press("Shift+Digit1");
    for (const zoom of ["50%", "100%", "200%"]) {
      await page.locator(".canvas-zoom-trigger").click();
      await page
        .getByRole("menuitemradio", { name: zoom, exact: true })
        .click();
      const positions = await page
        .getByTestId("connector-video1")
        .evaluate((el) => {
          const curve = el as SVGPathElement;
          const screen = (p: DOMPoint) =>
            new DOMPoint(p.x, p.y).matrixTransform(curve.getScreenCTM()!);
          const a = screen(curve.getPointAtLength(0)),
            b = screen(curve.getPointAtLength(curve.getTotalLength()));
          const add = document
            .querySelector("[data-testid=canvas-node-image] .node-add-follow")!
            .getBoundingClientRect();
          const del = curve
            .closest(".connection")!
            .querySelector(".connection-delete")!
            .getBoundingClientRect();
          return {
            gap: add.x - a.x,
            y: add.y + add.height / 2 - a.y,
            size: add.width,
            dx: del.x + del.width / 2 - (a.x + b.x) / 2,
            dy: del.y + del.height / 2 - (a.y + b.y) / 2,
          };
        });
      // The source gap is 8 logical px; desktop letterboxing scales its
      // visual size while the narrow surface retains the 8px contract.
      const surface = 1; // DS1.2 screen controls are never letterboxed/scaled.
      expect(positions.gap).toBeCloseTo(8 * surface, 1);
      expect(positions.y).toBeCloseTo(0, 1);
      expect(positions.dx).toBeCloseTo(0, 1);
      expect(positions.dy).toBeCloseTo(0, 1);
      expect(positions.size).toBeCloseTo((width <= 800 ? 44 : 28) * surface, 1);
    }
  }
});

test("工具菜单互斥并保留键盘焦点，减弱动态不播放动画", async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  const toggle = page.getByRole("button", {
    name: "展开画布工具",
    exact: true,
  });
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".add-node-menu")).toHaveCount(0);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(toggle).toBeFocused();
  await expect(page.getByTestId("infinite-canvas")).toHaveAttribute(
    "data-tool",
    "hand",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toggle.click();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  expect(
    await page
      .locator(".canvas-toolbar")
      .evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0);
});
