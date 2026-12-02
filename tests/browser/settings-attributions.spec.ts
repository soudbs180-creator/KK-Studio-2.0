import { expect, test } from "@playwright/test";
import catalog from "../../config/oss-attributions.json" with { type: "json" };
import { openSettingsSection } from "./helpers";

for (const width of [320, 1366]) {
  test(`软件更新在 ${width}px 展示正式开源致谢清单`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await openSettingsSection(page, "软件更新");
    const entry = page.getByRole("button", { name: "查看开源致谢" });
    await entry.click();
    const modal = page.getByRole("dialog", { name: "开源致谢", exact: true });
    await expect(modal).toBeVisible();
    await expect(
      modal.getByText(`${catalog.attributions.length} 项开源致谢`, {
        exact: false,
      }),
    ).toBeVisible();
    const complete = modal.getByRole("button", { name: "完成", exact: true });
    async function expectPanelFits() {
      const geometry = await modal.evaluate((dialog) => {
        const shell = dialog.querySelector(".kk-modal-shell")!;
        const body = dialog.querySelector(".kk-modal__body")!;
        const close = dialog.querySelector(".kk-modal__close-btn")!;
        const rect = dialog.getBoundingClientRect();
        const closeRect = close.getBoundingClientRect();
        return {
          shellWidth: shell.getBoundingClientRect().width,
          dialogWidth: rect.width,
          bodyOverflow: body.scrollWidth - body.clientWidth,
          closeFits: closeRect.right <= rect.right,
          dialogBottom: rect.bottom,
        };
      });
      expect(geometry.dialogWidth).toBeLessThanOrEqual(width);
      expect(geometry.shellWidth).toBeLessThanOrEqual(geometry.dialogWidth);
      expect(geometry.bodyOverflow).toBe(0);
      expect(geometry.closeFits).toBe(true);
      const footer = (await complete.boundingBox())!;
      expect(footer.y + footer.height).toBeLessThan(geometry.dialogBottom);
    }
    await expectPanelFits();
    for (const item of catalog.attributions) {
      const row = modal.locator(".oss-attribution-list > li").filter({
        has: page.getByRole("heading", { name: item.name, exact: true }),
      });
      await expect(row).toContainText(item.author);
      await expect(row).toContainText(item.license);
      await expect(
        row.getByRole("link", { name: "查看源仓库 ↗" }),
      ).toHaveAttribute("href", item.repoUrl);
    }
    for (const item of catalog.restrictedReferences)
      await expect(
        modal.getByRole("heading", { name: item.name, exact: true }),
      ).toHaveCount(0);
    const first = modal.locator(".oss-attribution-list > li").first();
    await first.locator("summary").click();
    await expect(first.getByText(catalog.attributions[0].note)).toBeVisible();
    await expectPanelFits();
    await modal.screenshot({ path: info.outputPath("attributions.png") });
    await complete.click();
    await expect(modal).toHaveCount(0);
    await expect(entry).toBeFocused();
  });
}
