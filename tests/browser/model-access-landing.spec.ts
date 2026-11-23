import { expect, test } from "@playwright/test";
import { selectSettingsSection } from "./helpers";
import { BROWSER_STORAGE_KEYS } from "../../src/runtime/storage-contract";

test("模型接入首页在连接读回后列出真实账号，配置同地址的第二个账号", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  await selectSettingsSection(page, "模型接入");
  const settings = page.getByRole("region", { name: "设置", exact: true });
  await expect(
    settings.getByRole("group", { name: "选择接入方式" }).getByRole("button"),
  ).toHaveCount(4);
  await page.evaluate((key) => {
    const accounts = [1, 2].map((n) => ({
      id: "saved-account-" + n,
      provider: "验收" + n,
      displayName: "已配置账号" + n,
      kind: "user_byok",
      channel: "relay",
      baseUrl: "https://example.invalid/v1",
      model: "account-model-" + n,
      capabilities: {
        modalities: ["text"],
        operations: ["chat"],
        async: false,
      },
      state: "active",
      concurrencyLimit: 1,
    }));
    localStorage.setItem(key, JSON.stringify(accounts));
    window.dispatchEvent(new Event("kk:provider-connections"));
  }, BROWSER_STORAGE_KEYS.providerConnections);
  const overview = settings.locator('[data-pencil-node="xwfhh"]');
  await expect(overview.getByRole("listitem")).toHaveCount(2);
  const add = overview.getByRole("button", { name: "添加连接", exact: true });
  await expect(add).toHaveCSS("border-radius", "8px");
  await expect(add).toHaveCSS("height", "40px");
  await expect(settings.getByRole("tab", { name: "官方直连 API" })).toHaveCount(
    0,
  );
  const second = overview
    .getByRole("listitem")
    .filter({ hasText: "已配置账号2" });
  await second.getByRole("button", { name: "配置", exact: true }).click();
  await expect(
    settings.getByRole("heading", {
      name: "已配置账号2",
      level: 2,
      exact: true,
    }),
  ).toBeVisible();
  const advanced = settings
    .locator(".provider-form:visible details")
    .filter({ hasText: "展开连接名称与模型" });
  if ((await advanced.getAttribute("open")) === null)
    await advanced.locator("summary").click();
  await expect(settings.getByLabel("模型名称")).toHaveValue("account-model-2");
  await settings
    .getByRole("button", { name: "返回模型接入", exact: true })
    .click();
  await second.getByRole("button", { name: "更多操作：已配置账号2" }).click();
  await second.getByRole("button", { name: "查看此连接的模型" }).click();
  await expect(
    settings.getByRole("combobox", { name: "连接", exact: true }),
  ).toHaveValue("saved-account-2");
  await selectSettingsSection(page, "模型接入");
  await overview.getByRole("button", { name: "添加连接" }).click();
  await expect(
    settings.getByRole("group", { name: "选择接入方式" }).getByRole("button"),
  ).toHaveCount(4);
});
