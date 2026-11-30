import { expect, test } from "@playwright/test";
import { openWorkspace, showCanvasNavigation } from "./helpers";

test("Pen 画布输入保持屏幕尺寸，缩放与响应式切换不丢草稿", async ({ page }) => {
  await openWorkspace(page);
  await showCanvasNavigation(page);
  await page.getByTestId("canvas-node-image").click();
  const composer = page.getByTestId("image-composer");
  const input = composer.getByRole("textbox", { name: "图片提示词" });
  await expect(composer).toHaveClass(/canvas-composer-screen/);
  await expect(
    page.locator(".canvas-stage .canvas-composer-screen"),
  ).toHaveCount(0);
  await input.fill("保留在原图片节点的缩放草稿");
  const cardWidths: number[] = [];
  for (const zoom of ["50%", "100%", "200%"]) {
    await page.locator(".canvas-zoom-trigger").click();
    await page.getByRole("menuitemradio", { name: zoom, exact: true }).click();
    await expect(composer).toHaveCSS("width", "652px");
    await expect(input).toHaveCSS("height", "80px");
    await expect(input).toHaveCSS("font-size", "16px");
    await expect(input).toHaveValue("保留在原图片节点的缩放草稿");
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

test("Pen 添加菜单使用紧凑尺寸，悬停与键盘关闭不改变行高", async ({ page }) => {
  await openWorkspace(page);
  const trigger = page.getByRole("button", { name: "添加资源", exact: true });
  await trigger.click();
  const menu = page.getByRole("menu", { name: "添加节点", exact: true });
  const textRow = menu.getByRole("menuitem", { name: "文本", exact: true });
  await expect(menu).toHaveCSS("width", "288px");
  await expect(textRow).toBeFocused();
  await expect(textRow).toHaveCSS("height", "48px");
  await expect(textRow.locator("strong")).toHaveCSS("font-size", "14px");
  await expect(textRow.locator("strong")).toHaveCSS("font-weight", "600");
  await expect(textRow).toHaveCSS("border-radius", "12px");
  await expect(textRow.locator(".add-node-icon-box svg")).toHaveCSS(
    "width",
    "28px",
  );
  await expect(textRow.locator("small")).toHaveCSS("font-size", "12px");
  await expect(textRow.locator(".add-node-icon-box")).toHaveCSS(
    "width",
    "32px",
  );
  await menu.getByRole("menuitem", { name: "图片", exact: true }).hover();
  await expect(textRow).toHaveCSS("height", "48px");
  await menu.press("ArrowDown");
  await expect(
    menu.getByRole("menuitem", { name: "表格", exact: true }),
  ).toBeFocused();
  await menu.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.setViewportSize({ width: 390, height: 600 });
  await trigger.click();
  await expect(menu).toHaveCSS("width", "288px");
  const box = (await menu.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(600);
});

test("添加菜单双击与选择确认始终创建原点击类型", async ({ page }) => {
  await openWorkspace(page);
  const trigger = page.getByRole("button", { name: "添加资源", exact: true });
  await trigger.click();
  const menu = page.getByRole("menu", { name: "添加节点", exact: true });
  const imageRow = menu.getByRole("menuitem", { name: "图片", exact: true });
  await imageRow.dblclick();
  await expect(page.getByTestId(/^canvas-node-added-image-/)).toHaveCount(1);
  await expect(page.getByTestId(/^canvas-node-added-video-/)).toHaveCount(0);
  await trigger.click();
  await expect
    .poll(() =>
      menu.evaluate(
        (el) =>
          el
            .getAnimations()
            .filter((animation) => animation.playState === "running").length,
      ),
    )
    .toBe(0);
  const before = (await imageRow.boundingBox())!;
  await imageRow.click();
  await expect(
    menu.getByRole("button", { name: "添加图片", exact: true }),
  ).toBeVisible();
  const after = (await imageRow.boundingBox())!;
  expect(after.y).toBeCloseTo(before.y, 1);
  await menu.getByRole("button", { name: "添加图片", exact: true }).click();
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
