import { expect, test } from "@playwright/test";
import { openSettingsSection } from "./helpers";

test("桌面模型接入及渠道详情只有当前导航项显示选中底色", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  const nav = page.getByRole("navigation", { name: "设置分类" });
  const general = nav.getByRole("button", { name: "通用设置", exact: true });
  const providers = nav.getByRole("button", { name: "模型接入", exact: true });
  await expect(general).toHaveAttribute("aria-current", "page");
  await providers.click();
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  await expect(providers).toHaveAttribute("aria-current", "page");
  await expect(general).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  expect(
    await general.evaluate((row) => getComputedStyle(row).transitionProperty),
  ).toBe("color");
  await page.getByRole("button", { name: "API 服务", exact: true }).click();
  await expect(providers).toHaveAttribute("aria-current", "page");
  await general.click();
  await expect(general).toHaveAttribute("aria-current", "page");
  await expect(providers).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});

for (const width of [320, 390, 1920]) {
  test(`扩展分类文字与命中区完整 ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1920 ? 1080 : 480 });
    await page.goto("/");
    await openSettingsSection(page, "扩展与 MCP");
    const dialog = page.getByRole("region", { name: "设置", exact: true });
    await dialog
      .getByRole("button", { name: "管理 Skills", exact: true })
      .click();
    const tabs = dialog.getByRole("tablist", { name: "Skill、MCP 与协作伙伴" });
    const bounds = await tabs.boundingBox();
    for (const tab of await tabs.getByRole("tab").all()) {
      const geometry = await tab.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const text = element.querySelector("span")!.getBoundingClientRect();
        const parent = element.parentElement!.getBoundingClientRect();
        return {
          right: box.right,
          parentRight: parent.right,
          textLeft: text.left,
          textRight: text.right,
          left: box.left,
          width: box.width,
          hit: element.contains(
            document.elementFromPoint(
              box.x + box.width / 2,
              box.y + box.height / 2,
            ),
          ),
        };
      });
      expect(geometry.right).toBeLessThanOrEqual(geometry.parentRight);
      expect(geometry.textLeft).toBeGreaterThanOrEqual(geometry.left);
      expect(geometry.textRight).toBeLessThanOrEqual(geometry.right);
      expect(geometry.hit).toBe(true);
    }
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    await tabs.getByRole("tab", { name: /协作伙伴/ }).click();
    await expect(tabs.getByRole("tab", { name: /协作伙伴/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await tabs.getByRole("tab", { name: /^MCP/ }).click();
    await expect(dialog.getByLabel("MCP服务器名称")).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath(`evidence/settings-extensions-${width}.png`),
      animations: "disabled",
    });
  });
}
