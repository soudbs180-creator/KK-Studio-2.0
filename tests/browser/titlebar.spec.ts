import { expect, test } from "@playwright/test";
import { openSettings } from "./helpers";

for (const width of [390, 1099, 1920]) {
  test(`Web 顶栏 ${width}px 保留导航且不显示原生窗口按钮`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1080 });
    await page.goto("/");
    await expect(page.locator(".app")).toHaveAttribute("data-host", "web");
    await expect(
      page.locator(".topbar, .window-controls, [data-tauri-drag-region]"),
    ).toHaveCount(0);
    const nav = page.getByRole("navigation", { name: "主导航" });
    const projects = nav.getByRole("button", { name: "项目库", exact: true });
    await projects.focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("region", { name: "项目库", exact: true }),
    ).toBeVisible();
    await expect(projects).toHaveAttribute("aria-current", "page");
    await openSettings(page);
    await expect(
      page.getByRole("region", { name: "设置", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("region", { name: "项目库", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
