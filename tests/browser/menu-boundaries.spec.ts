import { expect, test } from "@playwright/test";
import { touchTest, expandSidebar } from "./helpers";
import { openWorkspace, showCanvasNavigation } from "./helpers";

for (const width of [1099, 1920]) {
  test(`应用菜单使用统一几何 ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1080 });
    await page.goto("/");
    for (const name of ["文件", "编辑", "窗口", "帮助"]) {
      await page.getByRole("button", { name, exact: true }).click();
      const menu = page.locator(".menu-popover");
      await expect(menu).toHaveCSS("border-radius", "12px");
      for (const button of await menu.locator("button").all()) {
        await expect(button).toHaveCSS("height", "32px");
        await expect(button).toHaveCSS("border-radius", "8px");
      }
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
    }
  });
}

touchTest("手机断点清除账号弹层并保留固定顶栏操作", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expandSidebar(page);
  await page.getByRole("button", { name: /，本地登录$/ }).click();
  await expect(page.locator(".account-popup")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".account-popup")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "切换项目", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "搜索", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /，本地登录$/ }).click();
  await expect(page.locator(".account-popup")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".account-popup")).toHaveCount(0);
});

test("侧栏菜单在同一侧栏中的其他操作开始时关闭", async ({ page }) => {
  await page.goto("/");
  await expandSidebar(page);
  const sort = page.getByRole("button", {
    name: "项目显示与排序",
    exact: true,
  });
  const account = page.getByRole("button", { name: /，本地登录$/ });
  await sort.click();
  await account.click();
  await expect(page.getByRole("menu", { name: "项目显示与排序" })).toHaveCount(
    0,
  );
  await expect(page.locator(".account-popup")).toBeVisible();
  await account.click();
  await expect(page.locator(".account-popup")).toHaveCount(0);
  await account.click();
  await sort.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".account-popup")).toHaveCount(0);
  await expect(
    page.getByRole("menu", { name: "项目显示与排序" }),
  ).toBeVisible();
  await account.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu", { name: "项目显示与排序" })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await expect(page.locator(".account-popup")).toHaveCount(0);
  await expect(account).toHaveAttribute("aria-expanded", "false");
});

test("工具菜单切换到资产弹窗后不在背景残留", async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "展开画布工具", exact: true }).click();
  await expect(page.getByRole("menu", { name: "画布工具选择" })).toBeVisible();
  await page.getByRole("button", { name: "资源管理", exact: true }).click();
  await expect(page.getByRole("region", { name: "资产管理" })).toBeVisible();
  await expect(
    page.getByRole("menu", { name: "画布工具选择", includeHidden: true }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "资产管理" })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "资源管理", exact: true }),
  ).toBeFocused();
  await expect(page.locator(".canvas-tool-menu")).toHaveCount(0);
});

test("侧栏项目文件夹右键菜单在点击行收起时关闭", async ({ page }) => {
  await page.goto("/");
  await expandSidebar(page);
  await page.getByRole("button", { name: "创建项目文件夹" }).click();
  const toggle = page.locator(".folder-heading-toggle").first();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.click({ button: "right" });
  await expect(
    page.getByRole("menu", { name: "项目组设置", exact: true }),
  ).toBeVisible();
  await toggle.click();
  await expect(
    page.getByRole("menu", { name: "项目组设置", exact: true }),
  ).toHaveCount(0);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test("画布导航菜单在切换背景和连线时关闭且操作仍生效", async ({ page }) => {
  await openWorkspace(page);
  await showCanvasNavigation(page);
  const zoom = page.getByRole("button", { name: "画布缩放", exact: true });
  for (const selector of [".canvas-background", ".canvas-lines"]) {
    await zoom.click();
    const button = page.locator(selector);
    const before =
      selector === ".canvas-background"
        ? await page.getByTestId("infinite-canvas").getAttribute("class")
        : await button.getAttribute("aria-pressed");
    await button.click();
    await expect(page.getByRole("menu", { name: "画布缩放比例" })).toHaveCount(
      0,
    );
    await expect(zoom).toHaveAttribute("aria-expanded", "false");
    if (selector === ".canvas-background") {
      await expect(
        page.getByRole("dialog", { name: "画布背景选项", exact: true }),
      ).toBeVisible();
      await page
        .getByRole("button", {
          name: before?.includes("canvas-pattern-grid")
            ? "点状背景"
            : "网格背景",
          exact: true,
        })
        .click();
      await expect(page.getByTestId("infinite-canvas")).toHaveClass(
        before?.includes("canvas-pattern-grid")
          ? /canvas-pattern-dots/
          : /canvas-pattern-grid/,
      );
      await expect(
        page.getByRole("dialog", { name: "画布背景选项", exact: true }),
      ).toHaveCount(0);
    } else {
      await expect(button).toHaveAttribute(
        "aria-pressed",
        before === "true" ? "false" : "true",
      );
    }
  }
});
