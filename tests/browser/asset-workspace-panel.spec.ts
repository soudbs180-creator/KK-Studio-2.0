import { expect, test } from "@playwright/test";
import { openSettingsSection, openWorkspace, touchTest } from "./helpers";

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
  const frame = await page.locator(".workspace-content").boundingBox();
  const pageBounds = await panel.boundingBox();
  expect(frame).not.toBeNull();
  expect(pageBounds).toEqual({
    ...frame,
    width: frame!.width - 12,
    height: frame!.height - 12,
  });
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
    "height",
    "144px",
  );
  await page.screenshot({ path: info.outputPath("asset-manager-grid.png") });
  await panel.getByRole("button", { name: "列表视图", exact: true }).click();
  await expect(panel.locator(".asset-content")).toHaveClass(/\blist\b/);
  await expect(cards.first()).toHaveCSS("height", "64px");
  await expect(cards.first().locator(".asset-thumbnail")).toHaveCSS(
    "width",
    "40px",
  );
  await page.screenshot({ path: info.outputPath("asset-manager-list.png") });
  await search.fill("inspiration-city");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("inspiration-city.png");
  await cards.first().click();
  const details = panel.getByRole("complementary", { name: "选中资产详情" });
  await expect(details.locator("h3")).toHaveText("inspiration-city.png");
  await expect(details).toHaveCSS("width", "288px");
  await expect(details.locator(".asset-large-preview")).toHaveCSS(
    "height",
    "156px",
  );
  await panel.getByRole("button", { name: "网格视图", exact: true }).click();
  await expect(cards.first()).toHaveAttribute("aria-pressed", "true");
  await expect(search).toHaveValue("inspiration-city");
  await expect(details.locator("img")).toBeVisible();
  await search.clear();
  await panel.getByRole("button", { name: "多选", exact: true }).click();
  await expect(details).toHaveCount(0);
  await panel.getByRole("button", { name: "全选", exact: true }).click();
  await expect(
    panel.locator('[role="checkbox"][aria-checked="true"]'),
  ).toHaveCount(3);
  await panel.getByRole("button", { name: "取消全选", exact: true }).click();
  await expect(
    panel.locator('[role="checkbox"][aria-checked="true"]'),
  ).toHaveCount(0);
  const checkboxes = panel.getByRole("checkbox", { name: /^选择 / });
  await checkboxes.nth(0).click();
  await checkboxes.nth(1).press("Space");
  await expect(panel.locator(".asset-selection-label")).toHaveText("已选 2 项");
  await page.screenshot({ path: info.outputPath("asset-manager-multi.png") });
  await panel.getByRole("button", { name: "移入回收站", exact: true }).click();
  const confirm = panel.getByRole("dialog", {
    name: "将 2 项资产移入回收站？",
  });
  await confirm.getByRole("button", { name: "取消", exact: true }).click();
  await expect(
    panel.locator('[role="checkbox"][aria-checked="true"]'),
  ).toHaveCount(2);
  await panel.getByRole("button", { name: "移入回收站", exact: true }).click();
  await confirm.getByRole("button", { name: "确认移入回收站" }).click();
  await expect(cards).toHaveCount(1);
  await panel.getByRole("tab", { name: "垃圾箱" }).click();
  await expect(cards).toHaveCount(2);
  await panel.getByRole("button", { name: "多选", exact: true }).click();
  await panel.getByRole("button", { name: "全选", exact: true }).click();
  await expect(panel.getByRole("button", { name: "永久删除" })).toBeDisabled();
  await panel.getByRole("button", { name: "还原所选" }).click();
  await expect(cards).toHaveCount(0);
  await panel.getByRole("tab", { name: "画布", exact: true }).click();
  await expect(cards).toHaveCount(3);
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
    await panel.getByRole("button", { name: "切回画布资产面板" }).click();
    await expect(panel).toHaveAttribute("data-pencil-node", "CUSuY");
    await expect(panel.getByRole("textbox", { name: "搜索文件" })).toHaveValue(
      "海报",
    );
    await panel.getByRole("button", { name: "关闭资产管理" }).click();
    await expect(opener).toBeFocused();
  });
}

touchTest(
  "390 宽浅色资产页可单击详情并回到可滚动列表",
  async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page.getByRole("button", { name: "新建项目", exact: true }).click();
    await openSettingsSection(page, "通用设置");
    await page.getByRole("radio", { name: "浅色", exact: true }).check();
    await page.getByRole("button", { name: "返回工作区", exact: true }).click();
    await page.getByRole("button", { name: "资源管理", exact: true }).tap();
    const panel = page.getByTestId("asset-panel");
    await panel.getByRole("button", { name: "打开完整资产管理" }).tap();
    const upload = panel.getByRole("button", { name: "导入", exact: true });
    const picker = page.waitForEvent("filechooser");
    await upload.tap();
    await (await picker).setFiles("public/fixtures/demo/blue-hour.png");
    await panel.getByRole("button", { name: "全部资产", exact: true }).tap();
    await expect(upload).toHaveCSS("height", "44px");
    await panel.getByRole("button", { name: "选择 blue-hour.png" }).tap();
    const details = panel.getByRole("complementary", { name: "选中资产详情" });
    await expect(details.locator("img")).toBeVisible();
    await page.screenshot({
      path: info.outputPath("asset-manager-mobile.png"),
    });
    await details.getByRole("button", { name: "返回资产" }).tap();
    await expect(details).toHaveCount(0);
    await expect(
      panel.getByRole("button", { name: "选择 blue-hour.png" }),
    ).toBeVisible();
  },
);
