import { expect, test } from "@playwright/test";
import { openWorkspace } from "./helpers";

test("完整资产管理在桌面保留左侧导航、搜索和结果区域", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openWorkspace(page);
  await page.getByRole("button", { name: "资源管理", exact: true }).click();
  const panel = page.getByTestId("asset-panel");
  await panel.getByRole("button", { name: "打开完整资产管理" }).click();
  const search = panel.getByRole("textbox", { name: "搜索文件" });
  const scope = panel.getByRole("group", { name: "浏览范围" });
  await page.screenshot({ path: info.outputPath("asset-manager-empty.png") });
  await expect(panel).toHaveCSS("width", "900px");
  const navigation = (await scope.boundingBox())!;
  const field = (await search.boundingBox())!;
  expect(navigation.x + navigation.width).toBeLessThan(field.x);
  await expect(
    panel.getByRole("button", { name: "导入", exact: true }),
  ).toBeInViewport({
    ratio: 1,
  });
  const chooser = page.waitForEvent("filechooser");
  await panel.getByRole("button", { name: "导入", exact: true }).click();
  await (
    await chooser
  ).setFiles([
    "public/design/pen/inspiration-camera.png",
    "public/design/pen/inspiration-city.png",
    "public/design/pen/inspiration-product.png",
  ]);
  await expect(
    panel.getByRole("status").filter({ hasText: "已导入 3 项" }),
  ).toBeVisible();
  await scope.getByRole("button", { name: "全部资产", exact: true }).click();
  const cards = panel.locator(".asset-card");
  await expect(cards).toHaveCount(3);
  await panel.getByRole("button", { name: "网格视图", exact: true }).click();
  await expect(panel.locator(".asset-content")).toHaveClass(/\bgrid\b/);
  await expect(cards.first().locator(".asset-thumbnail")).toHaveCSS(
    "aspect-ratio",
    "140 / 128",
  );
  await page.screenshot({ path: info.outputPath("asset-manager-grid.png") });
  await panel.getByRole("button", { name: "列表视图", exact: true }).click();
  await expect(panel.locator(".asset-content")).toHaveClass(/\blist\b/);
  await expect(cards.first()).toHaveCSS("height", "72px");
  await page.screenshot({ path: info.outputPath("asset-manager-list.png") });
  await search.fill("inspiration-city");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("inspiration-city.png");
});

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
    await expect(panel).toHaveAttribute("data-pencil-node", "j7FfuS");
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
