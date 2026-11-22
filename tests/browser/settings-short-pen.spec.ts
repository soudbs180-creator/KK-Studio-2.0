import { expect, test } from "@playwright/test";
import { openSettingsSection } from "./helpers";

test("矮屏通用设置按 Pen 分组，详情可返回并保留已选偏好", async ({ page }) => {
  await page.setViewportSize({ width: 1120, height: 600 });
  await page.goto("/");
  await openSettingsSection(page, "通用设置");
  const panel = page.getByRole("region", { name: "设置", exact: true });
  const entry = panel.getByRole("button", { name: "创作偏好", exact: true });
  const back = panel.getByRole("button", { name: "返回通用设置" });
  const toggle = panel.getByRole("switch", { name: "浮岛布局" });
  await expect(panel.locator('[data-pencil-node="IqadT"]')).toBeVisible();
  await expect(toggle).toBeHidden();
  await entry.click();
  await expect(
    panel.getByRole("heading", { name: "创作偏好", exact: true }),
  ).toBeFocused();
  await toggle.click();
  const choice = await toggle.getAttribute("aria-checked");
  await back.click();
  await expect(entry).toBeFocused();
  await panel.getByRole("button", { name: "桌面与系统", exact: true }).click();
  await expect(panel.locator('[data-pencil-node="RbCQt"]')).toBeVisible();
  await expect(toggle).toBeHidden();
  await page.setViewportSize({ width: 1120, height: 800 });
  await expect(back).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-checked", choice!);
  await page.setViewportSize({ width: 1120, height: 640 });
  await expect(entry).toBeVisible();
});

test.describe("宽屏触摸设备", () => {
  test.use({ hasTouch: true });
  test("首页数量有完整热区并能打开", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    const count = page.getByRole("button", { name: "生成数量", exact: true });
    const box = await count.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
    await count.tap();
    await expect(
      page.getByRole("dialog", { name: "生成数量选项" }),
    ).toBeVisible();
  });
});
