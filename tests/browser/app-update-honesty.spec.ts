import { expect, test } from "@playwright/test";
import versions from "../../config/platform-versions.json" with { type: "json" };

test("未接入 updater 时旧偏好不能伪造检查或安装成功", async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "kk:update-preferences",
      JSON.stringify({
        autoCheckOnLaunch: true,
        notifyOnUpdates: true,
        channel: "beta",
      }),
    );
  });
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  const settings = page.getByRole("region", { name: "设置", exact: true });
  await settings.getByRole("button", { name: "软件更新", exact: true }).click();
  const update = settings.getByRole("region", {
    name: "软件更新",
    exact: true,
  });
  const check = update.getByRole("button", { name: "检查更新", exact: true });
  await expect(check).toBeEnabled();
  const api =
    "https://api.github.com/repos/soudbs180-creator/KK-Studio-2.0/releases/latest";
  await expect(update.getByRole("status")).toHaveCount(0);
  await expect(update.getByRole("switch")).toHaveCount(0);
  await expect(
    update.getByRole("link", { name: "查看正式发布记录", exact: true }),
  ).toHaveAttribute(
    "href",
    "https://github.com/soudbs180-creator/KK-Studio-2.0/releases",
  );
  await expect(update).not.toContainText("当前已是最新版本");
  await expect(update).not.toContainText("更新包已校验就绪");
  let response: { status: number; body: string } = { status: 503, body: "" };
  await page.route(api, (route) =>
    route.fulfill({ ...response, contentType: "application/json" }),
  );
  await check.click();
  await expect(update.getByRole("alert")).toContainText("503");
  response = {
    status: 200,
    body: JSON.stringify({
      tag_name: "v9.0.0",
      assets: [
        { name: "KK.Studio_9.0.0_x64-setup.exe" },
        { name: "KK.Design_1.0.0_x64-setup.exe" },
      ],
    }),
  };
  await check.click();
  await expect(update.getByRole("status")).toContainText("未提供 KK Design");
  await expect(
    update.getByRole("link", { name: "下载 Windows 安装包" }),
  ).toHaveCount(0);
  response.body = JSON.stringify({
    tag_name: "v1.0.0",
    assets: [{ name: "KK.Design_1.0.0_x64-setup.exe" }],
  });
  await check.click();
  await expect(update.getByRole("status")).toContainText("早于当前构建");
  await expect(
    update.getByRole("link", { name: "下载 Windows 安装包" }),
  ).toHaveCount(0);
  for (const width of [1920, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(update.locator("#automatic-downloads-label")).toHaveCount(0);
    await expect(
      update.locator("#automatic-downloads-description"),
    ).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath(`app-update-unavailable-${width}.png`),
      fullPage: true,
    });
  }
});

test("缺少对应安装包的公开记录不宣称桌面已经最新，也不提供旧包", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  const settings = page.getByRole("region", { name: "设置", exact: true });
  await settings.getByRole("button", { name: "软件更新", exact: true }).click();
  const update = settings.getByRole("region", {
    name: "软件更新",
    exact: true,
  });
  await expect(update).toBeVisible();
  await page.evaluate(() => Object.assign(window, { isTauri: true }));
  const check = update.getByRole("button", { name: "检查更新", exact: true });
  const download = update.getByRole("link", { name: "下载 Windows 安装包" });
  let tag = "v2.1.40";
  let assets: { name: string }[] = [];
  await page.route(
    "https://api.github.com/repos/soudbs180-creator/KK-Studio-2.0/releases/latest",
    (route) => route.fulfill({ json: { tag_name: tag, assets } }),
  );
  for (const version of ["v2.1.40", `v${versions.desktop}`]) {
    tag = version;
    await check.click();
    await expect(update.getByRole("status")).toContainText("未提供 KK Design");
    await expect(download).toHaveCount(0);
  }
  tag = "v99.0.0";
  await check.click();
  await expect(update.getByRole("status")).toContainText("未提供 KK Design");
  await expect(download).toHaveCount(0);
  assets = [{ name: "KK.Design_99.0.0_x64-setup.exe" }];
  await check.click();
  await expect(update.getByRole("status")).toContainText(
    "已发布 Windows 安装包",
  );
  await expect(download).toBeVisible();
});

test("画布中的更新浮框保持动作与说明同行并返回原画布", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  const canvas = page.getByRole("region", { name: "无限画布" });
  await expect(canvas).toBeVisible();
  await expect(page.locator(".conversation-panel")).toBeVisible();
  await page.evaluate(() => Object.assign(window, { isTauri: true }));
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  const settings = page.getByRole("region", { name: "设置", exact: true });
  await settings.getByRole("button", { name: "软件更新", exact: true }).click();
  const update = settings.getByRole("region", {
    name: "软件更新",
    exact: true,
  });
  const label = await update.locator("#release-check-label").boundingBox();
  const action = await update
    .getByRole("button", { name: "检查更新", exact: true })
    .boundingBox();
  expect(label).not.toBeNull();
  expect(action).not.toBeNull();
  expect(action!.x).toBeGreaterThan(label!.x);
  expect(
    Math.min(label!.y + label!.height, action!.y + action!.height),
  ).toBeGreaterThan(Math.max(label!.y, action!.y));
  const toggleChat = async () => {
    await page.getByRole("button", { name: "窗口", exact: true }).click();
    await page
      .getByRole("button", { name: "展开 / 收起对话", exact: true })
      .click();
  };
  await toggleChat();
  await expect(page.locator(".conversation-panel")).toBeHidden();
  await expect(update).toBeVisible();
  await toggleChat();
  await expect(page.locator(".conversation-panel")).toBeVisible();
  await expect(update).toBeVisible();
  await settings
    .getByRole("button", { name: "返回工作区", exact: true })
    .click();
  await expect(settings).toHaveCount(0);
  await expect(canvas).toBeVisible();
  await expect(page.locator(".conversation-panel")).toBeVisible();
});

test("签名更新偏好在下次启动生效，下载后仍等待明确安装", async ({ page }) => {
  await page.addInitScript((packageVersion: string) => {
    const key = "kk-studio-next:desktop-update:v1";
    if (!localStorage.getItem(key)) {
      localStorage.setItem(
        key,
        JSON.stringify({ autoCheck: false, autoDownload: false }),
      );
    }
    const commands: string[] = [];
    Object.assign(window, {
      isTauri: true,
      updateCommands: commands,
      __TAURI_INTERNALS__: {
        metadata: {
          currentWindow: { label: "main" },
          currentWebview: { label: "main" },
        },
        transformCallback: () => 1,
        unregisterCallback: () => undefined,
        invoke: async (command: string) => {
          commands.push(command);
          if (command === "desktop_update_enabled") return true;
          if (command === "read_creation_snapshot")
            return { status: "missing", snapshot: null };
          if (command === "plugin:updater|check")
            return {
              rid: 42,
              version: "99.0.0",
              currentVersion: packageVersion,
              rawJson: {},
            };
          if (command === "plugin:updater|download") return 43;
          if (command === "plugin:dialog|message") return "稍后";
          if (command === "list_library_files") return [];
          return null;
        },
      },
    });
  }, versions.desktop);
  const open = async () => {
    await page.getByRole("button", { name: "打开设置", exact: true }).click();
    const settings = page.getByRole("region", { name: "设置", exact: true });
    await settings
      .getByRole("button", { name: "软件更新", exact: true })
      .click();
    return settings.getByRole("region", { name: "软件更新", exact: true });
  };
  const commands = () =>
    page.evaluate(
      () => (window as Window & { updateCommands: string[] }).updateCommands,
    );
  await page.goto("/");
  let update = await open();
  const autoCheck = update.getByRole("switch", { name: "自动检查更新" });
  await expect(autoCheck).toBeEnabled();
  await autoCheck.click();
  await update.getByRole("switch", { name: "自动下载更新" }).click();
  expect(await commands()).not.toContain("plugin:updater|check");
  await page.reload();
  update = await open();
  await expect(update.getByRole("status")).toContainText(
    "已下载，等待确认安装",
  );
  expect(await commands()).toContain("plugin:updater|download");
  await update.getByRole("button", { name: "确认安装" }).click();
  await expect.poll(commands).toContain("plugin:dialog|message");
  expect(await commands()).not.toContain("plugin:updater|install");
});
