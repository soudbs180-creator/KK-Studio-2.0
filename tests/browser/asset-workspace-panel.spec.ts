import { expect, test } from "@playwright/test";
import { openWorkspace } from "./helpers";

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1000, height: 700 },
]) {
  test(`asset dock preserves filters and focus through expansion at ${viewport.width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize(viewport);
    await openWorkspace(page);
    const opener = page.getByRole("button", { name: "资源管理", exact: true });
    await opener.click();
    const panel = page.getByTestId("asset-panel");
    await expect(panel).toHaveAttribute("data-pencil-node", "CUSuY");
    await page.screenshot({ path: info.outputPath("asset-dock-hud.png") });
    const dock = page.locator('.workspace-panel-host[data-docked="true"]');
    const hud = (await page.locator(".canvas-hud-left").boundingBox())!;
    expect((await dock.boundingBox())!.y).toBeGreaterThanOrEqual(
      hud.y + hud.height,
    );
    await expect(panel).toHaveCSS("border-top-width", "1px");
    await panel.getByRole("button", { name: "全部资产" }).click();
    await panel.getByRole("button", { name: "喜欢" }).click();
    await expect(panel.getByRole("heading", { level: 2 })).toHaveText(
      "喜欢 · 全部资产",
    );
    for (const group of ["浏览范围", "内容分区"]) {
      const tops = await panel
        .getByRole("group", { name: group })
        .getByRole("button")
        .evaluateAll((buttons) =>
          buttons.map((button) => button.getBoundingClientRect().top),
        );
      expect(new Set(tops).size).toBe(1);
    }
    await panel.screenshot({ path: info.outputPath("pen-fP8Kc.png") });
    await panel.getByRole("button", { name: "收起资产面板" }).click();
    await expect(panel.getByRole("textbox")).toHaveCount(0);
    await panel.getByRole("button", { name: "展开资产面板" }).click();
    await expect(panel.getByRole("button", { name: "喜欢" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await panel.getByRole("button", { name: "当前项目" }).click();
    await panel.getByRole("button", { name: "喜欢" }).click();
    await panel.getByRole("textbox", { name: "搜索文件" }).fill("海报");
    await panel
      .getByRole("combobox", { name: "类型筛选" })
      .selectOption("image");
    const expand = panel.getByRole("button", { name: "打开完整资产管理" });
    await expect(expand).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath("asset-dock.png") });
    await expand.click();
    await expect(panel).toHaveAttribute("data-pencil-node", "GuAqj");
    await expect(panel.getByRole("button", { name: "喜欢" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(
      panel.getByRole("button", { name: "当前项目" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(panel.getByRole("combobox", { name: "类型筛选" })).toHaveValue(
      "image",
    );
    await expect(panel.getByRole("textbox", { name: "搜索文件" })).toHaveValue(
      "海报",
    );
    await expect
      .poll(() =>
        panel.locator("h2").evaluate((el) => {
          const box = el.getBoundingClientRect();
          return el.contains(
            document.elementFromPoint(box.left + 4, box.top + box.height / 2),
          );
        }),
      )
      .toBe(true);
    await page.screenshot({ path: info.outputPath("asset-page.png") });
    await panel.getByRole("button", { name: "关闭资产管理" }).click();
    await expect(opener).toBeFocused();
  });
}
