import { expect, test } from "@playwright/test";

test("通用开关通过键盘切换、持久化并反映滑块状态", async ({ page }) => {
  await page.goto("/");
  const opener = page.getByRole("button", { name: "打开设置", exact: true });
  await opener.click();

  const dialog = page.getByRole("region", { name: "设置", exact: true });
  const floating = dialog.getByRole("switch", { name: "浮岛布局" });
  const initial = await floating.getAttribute("aria-checked");
  const expected = initial === "true" ? "false" : "true";

  await floating.focus();
  await expect(floating).toBeFocused();
  await page.keyboard.press("Space");
  await expect(floating).toHaveAttribute("aria-checked", expected);
  const thumbTransform = expect.poll(() =>
    floating.locator("span").evaluate((element) => {
      return getComputedStyle(element).transform;
    }),
  );
  if (expected === "true") {
    await thumbTransform.not.toBe("none");
  } else {
    await thumbTransform.toBe("none");
  }
  await expect
    .poll(() =>
      page.evaluate(() => {
        const value = localStorage.getItem("kk-studio-next:settings:v1");
        return value ? JSON.parse(value).floatingLayout : null;
      }),
    )
    .toBe(expected === "true");

  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  await page.reload();
  await opener.click();
  await expect(
    page
      .getByRole("region", { name: "设置", exact: true })
      .getByRole("switch", {
        name: "浮岛布局",
      }),
  ).toHaveAttribute("aria-checked", expected);
});

test("网页隐藏桌面专属开关，检查版本前不展示下载", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  const dialog = page.getByRole("region", { name: "设置", exact: true });

  for (const name of ["开机自启动", "系统托盘图标", "防止系统休眠"]) {
    await expect(dialog.getByRole("switch", { name })).toHaveCount(0);
  }

  await dialog.getByRole("button", { name: "软件更新", exact: true }).click();
  const updates = dialog.getByRole("region", { name: "软件更新", exact: true });
  await expect(
    updates.getByRole("link", { name: "下载 Windows 安装包", exact: true }),
  ).toHaveCount(0);
  await expect(
    updates.getByRole("button", { name: "检查更新", exact: true }),
  ).toBeEnabled();

  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "打开设置", exact: true }),
  ).toBeFocused();
});
