import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const versions = JSON.parse(
  readFileSync(
    new URL("../../config/platform-versions.json", import.meta.url),
    "utf8",
  ),
) as { desktop: string; web: string };

test("Web account and update UI display the Web platform version", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /，本地登录$/ }).click();
  const popup = page.locator(".account-popup");
  await expect(popup).toContainText(`浏览器版 · v${versions.web}`);
  await popup.getByRole("button", { name: "查看", exact: true }).click();
  const settings = page.getByRole("region", { name: "设置", exact: true });
  await expect(
    settings.getByRole("heading", { name: "软件更新", exact: true }),
  ).toBeVisible();
  const update = settings.getByRole("region", {
    name: "软件更新",
    exact: true,
  });
  await expect(update).toContainText(`浏览器版 · 当前版本 ${versions.web}`);
  const filename = `KK.Design_${versions.desktop}_x64-setup.exe`;
  const url = `https://github.com/soudbs180-creator/KK-Studio-2.0/releases/download/v${versions.desktop}/${filename}`;
  await page.route(
    "https://api.github.com/repos/soudbs180-creator/KK-Studio-2.0/releases/latest",
    (route) =>
      route.fulfill({
        json: {
          tag_name: `v${versions.desktop}`,
          assets: [{ name: filename }],
        },
      }),
  );
  await update.getByRole("button", { name: "检查更新", exact: true }).click();
  const download = update.getByRole("link", {
    name: "下载 Windows 安装包",
    exact: true,
  });
  await expect(download).toHaveAttribute("href", url);
  await expect(download).toHaveAttribute("download", filename);
  await expect(download).not.toHaveAttribute("target", "_blank");
  await page.route(url, (route) =>
    route.fulfill({
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
      body: "MZ installer download fixture",
    }),
  );
  const started = page.waitForEvent("download");
  await download.click();
  expect((await started).suggestedFilename()).toBe(filename);
  await expect(page).toHaveURL("/");
  await expect(update.getByRole("status")).toContainText(
    `Windows 安装包与当前桌面版本一致（v${versions.desktop}）`,
  );
});
