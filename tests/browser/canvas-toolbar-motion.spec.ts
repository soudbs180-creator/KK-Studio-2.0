import { expect, test } from "@playwright/test";
import { openWorkspace } from "./helpers";

const scenarios = [
  { width: 1920, height: 1080, theme: "dark", reduced: false },
  { width: 1099, height: 800, theme: "light", reduced: false },
  { width: 390, height: 680, theme: "light", reduced: true },
] as const;

for (const { width, height, theme, reduced } of scenarios) {
  test(`画布工具栏动效与焦点 ${width}px ${theme}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({
      reducedMotion: reduced ? "reduce" : "no-preference",
    });
    await openWorkspace(page);
    await page.evaluate((mode) => {
      document.documentElement.dataset.theme = mode;
    }, theme);

    const toolbar = page.getByRole("toolbar", {
      name: "画布工具",
      exact: true,
    });
    const currentTool = toolbar.getByRole("button", { name: "选择画布工具" });
    const icon = currentTool.locator(".toolbar-icon");
    await expect(toolbar).toHaveCSS(
      "background-color",
      theme === "dark" ? "rgb(37, 37, 41)" : "rgb(255, 255, 255)",
    );
    await expect(page.locator('[data-pencil-node="fyLo3"]')).toHaveCSS(
      "background-color",
      theme === "dark" ? "rgb(37, 37, 41)" : "rgb(255, 255, 255)",
    );
    const disclosure = toolbar.getByRole("button", { name: "展开画布工具" });
    await expect(disclosure).toHaveCSS("width", "24px");
    await expect(disclosure).toHaveCSS("height", "44px");
    await expect(currentTool).toHaveAttribute("aria-pressed", "true");
    const initialBox = (await currentTool.boundingBox())!;
    await page.mouse.move(
      initialBox.x + initialBox.width / 2,
      initialBox.y + initialBox.height / 2,
    );
    await page.mouse.down();
    await expect(icon).toHaveCSS("scale", reduced ? "none" : "0.97");
    expect(await currentTool.boundingBox()).toEqual(initialBox);
    await page.mouse.up();
    await expect(icon).toHaveCSS("scale", "none");

    for (const [buttonName, menuName] of [
      ["展开画布工具", "画布工具选择"],
      ["喜欢与标签", "喜欢与标签"],
      ["帮助与快捷键", "帮助与快捷键"],
      ["添加资源", "添加节点"],
    ]) {
      const trigger = toolbar.getByRole("button", {
        name: buttonName,
        exact: true,
      });
      const menu = page.getByRole("menu", { name: menuName, exact: true });
      await trigger.focus();
      await page.keyboard.press("Enter");
      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      await expect(menu).toHaveCSS(
        "animation-name",
        reduced ? "none" : "canvas-toolbar-menu-enter",
      );
      if (!reduced) await expect(menu).toHaveCSS("animation-duration", "0.18s");
      await expect(menu).toHaveCSS("translate", "none");
      const box = (await menu.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      if (menuName === "画布工具选择") {
        await expect(menu).toHaveCSS("width", "240px");
        await expect(menu).toHaveCSS(
          "background-color",
          theme === "dark" ? "rgb(20, 20, 22)" : "rgb(244, 245, 247)",
        );
        await trigger.focus();
        await page.keyboard.press("ArrowUp");
        const handTool = menu.getByRole("menuitemradio", { name: "抓手工具" });
        await expect(handTool).toBeFocused();
        await page.keyboard.press("End");
        await expect(handTool).toBeFocused();
        await page.screenshot({ path: info.outputPath("toolbar-menu.png") });
      }
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await expect(trigger).toBeFocused();
    }
  });
}
