import { expect, test } from "@playwright/test";
import {
  expandProviderAdvanced,
  openOfficialApi,
  selectSettingsSection,
} from "./helpers";
import { BROWSER_STORAGE_KEYS } from "../../src/runtime/storage-contract";

test("连接与供应商在连接读回后列出 API 与账号并可管理主 Agent", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  await selectSettingsSection(page, "模型接入");
  const settings = page.getByRole("region", { name: "设置", exact: true });
  await expect(
    settings.getByRole("heading", { name: "连接与供应商" }),
  ).toBeVisible();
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
    localStorage.setItem(
      key,
      JSON.stringify([
        ...accounts,
        {
          ...accounts[0],
          id: "saved-oauth",
          provider: "oauth",
          displayName: "授权连接",
          kind: "user_oauth_local",
          channel: "oauth",
          baseUrl: undefined,
          model: undefined,
        },
      ]),
    );
    window.dispatchEvent(new Event("kk:provider-connections"));
  }, BROWSER_STORAGE_KEYS.providerConnections);
  const overview = settings.locator('[data-pencil-node="xwfhh"]');
  const list = overview.getByRole("list", { name: "供应商 3" });
  await expect(list.getByRole("listitem")).toHaveCount(3);
  await expect(
    list.getByRole("listitem").filter({ hasText: "授权连接" }),
  ).toContainText("账号授权");
  await settings.screenshot({
    path: info.outputPath("connections-and-providers.png"),
  });
  const add = overview.getByRole("button", { name: "添加连接", exact: true });
  await overview.getByRole("button", { name: "模型管理", exact: true }).click();
  await expect(
    settings.getByRole("heading", { name: "模型管理", exact: true }),
  ).toBeVisible();
  await expect(
    settings.getByRole("combobox", { name: "连接", exact: true }),
  ).toHaveValue("saved-account-1");
  await settings
    .getByRole("button", { name: "返回模型接入", exact: true })
    .click();
  await expect(add).toHaveCSS("border-radius", "8px");
  await expect(add).toHaveCSS("height", "40px");
  await expect(settings.getByRole("tab", { name: "官方直连 API" })).toHaveCount(
    0,
  );
  const second = overview
    .getByRole("listitem")
    .filter({ hasText: "已配置账号2" });
  await expect(second).toContainText("中转 API");
  await expect(second).toContainText("example.invalid · 1 个模型");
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
  await settings.getByRole("button", { name: "管理主 Agent" }).click();
  await expect(
    settings.getByRole("heading", { name: "Codex 登录身份" }),
  ).toBeVisible();
  await expect(
    settings.getByRole("heading", { name: /Codex 主 Agent/ }),
  ).toBeVisible();
  await settings
    .getByRole("button", { name: "返回模型接入", exact: true })
    .click();
  await add.click();
  await expect(
    settings.getByRole("group", { name: "选择接入方式" }).getByRole("button"),
  ).toHaveCount(4);
});

test("供应商行读取中转 API 的余额、已用、剩额和倍率", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const base = "https://billing.example.test/v1";
  const key = "fixture-provider-billing-key";
  let remaining = 12.8;
  await page.route(base + "/usage", async (route) => {
    expect(route.request().headers().authorization).toBe(`Bearer ${key}`);
    await route.fulfill({
      json: {
        mode: "quota_limited",
        isValid: true,
        balance: remaining,
        unit: "USD",
        quota: { used: 20 - remaining, remaining, limit: 20 },
      },
    });
  });
  await page.route(base + "/sub2api/billing", async (route) => {
    expect(route.request().headers().authorization).toBe(`Bearer ${key}`);
    await route.fulfill({
      json: {
        object: "sub2api.key_billing",
        schema_version: 1,
        billing_scope: "token",
        effective_rate_multiplier: 0.42,
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  await selectSettingsSection(page, "模型接入");
  const settings = page.getByRole("region", { name: "设置", exact: true });
  await openOfficialApi(settings);
  await settings.getByRole("tab", { name: "中转路由 Gateway" }).click();
  const relay = settings.getByRole("region", { name: "中转站 API Key 配置" });
  await expandProviderAdvanced(relay);
  await relay.getByLabel("提供商", { exact: true }).fill("计费验收中转");
  await relay.getByLabel("接口地址", { exact: true }).fill(base);
  await relay.getByLabel("API Key", { exact: true }).fill(key);
  await relay.getByLabel("模型名称", { exact: true }).fill("fixture-model");
  await relay.getByRole("button", { name: "保存连接", exact: true }).click();
  await settings
    .getByRole("button", { name: "返回模型接入", exact: true })
    .click();
  const row = settings
    .getByRole("listitem")
    .filter({ hasText: "计费验收中转" });
  const readings = row.getByRole("status");
  await expect(readings).toContainText("倍率 0.42×");
  await expect(readings).toContainText(/余额.*12\.80/);
  await expect(readings).toContainText(/已用.*7\.20/);
  await expect(readings).toContainText(/剩余额度.*12\.80.*20\.00/);
  await settings.screenshot({ path: info.outputPath("provider-billing.png") });
  remaining = 0;
  await row.getByRole("button", { name: "刷新余额与倍率" }).click();
  await expect(readings).toContainText(/余额.*0\.00/);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    key,
  );
});
