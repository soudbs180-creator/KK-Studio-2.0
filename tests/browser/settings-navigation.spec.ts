// Hierarchical navigation and fixture-only IPC cancellation boundaries.
import { expect, test, type Page } from "@playwright/test";
import { expandProviderAdvanced } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test("Pen 窄网页设置先打开分类，通用详情独立滚动", async ({ page }, info) => {
  await page.goto("/?view=desktop");
  const tabs = page.getByRole("navigation", { name: "主导航" });
  const settings = tabs.getByRole("button", { name: "设置", exact: true });
  await settings.tap();
  const panel = page.locator(".settings-panel");
  const nav = panel.getByRole("navigation", { name: "设置分类" });
  await expect(nav).toBeVisible();
  await expect(nav).toHaveAttribute("data-pencil-node", "JoDyB");
  await expect(settings).toHaveAttribute("aria-current", "page");
  expect(await panel.boundingBox()).toEqual({
    x: 12,
    y: 12,
    width: 366,
    height: 744,
  });
  const search = panel.getByRole("searchbox", { name: "搜索设置" });
  await expect(search).toBeVisible();
  await expect(
    nav.getByRole("button", { name: "快捷键", exact: true }),
  ).toBeVisible();
  await expect(
    nav.getByRole("button", { name: "扩展与工具", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("settings-categories.png") });
  await search.fill("模型");
  await expect(
    nav.getByRole("button", { name: "模型接入", exact: true }),
  ).toBeVisible();
  await expect(
    nav.getByRole("button", { name: "通用设置", exact: true }),
  ).toHaveCount(0);
  await search.clear();
  await nav.getByRole("button", { name: "通用设置", exact: true }).tap();
  await expect(panel.getByRole("heading", { name: "通用设置" })).toBeVisible();
  await expect(panel).toHaveAttribute("data-pencil-node", "V5y4V");
  const content = panel.locator(".settings-content");
  expect(await content.boundingBox()).toEqual({
    x: 12,
    y: 68,
    width: 366,
    height: 688,
  });
  expect(
    await panel
      .getByRole("combobox", { name: "界面语言" })
      .evaluate(
        (control) =>
          control.closest(".kk-inline-select")?.getBoundingClientRect().width,
      ),
  ).toBe(334);
  expect(
    (await panel.getByRole("radiogroup", { name: "主题外观" }).boundingBox())
      ?.width,
  ).toBe(334);
  const theme = panel.getByRole("radio", { name: "跟随系统", exact: true });
  await theme.check();
  await expect(theme).toBeChecked();
  await panel.getByRole("button", { name: "收起设置提示" }).tap();
  await page.screenshot({ path: info.outputPath("settings-general.png") });
  const back = panel.getByRole("button", { name: "返回设置分类" });
  await expect(back).toHaveAttribute("data-pencil-node", "OBN8X");
  await back.tap();
  await expect(nav).toBeVisible();
  await expect(nav).toHaveAttribute("data-pencil-node", "JoDyB");
  await nav.getByRole("button", { name: "模型接入", exact: true }).tap();
  await expect(
    panel.getByRole("group", { name: "选择接入方式" }).getByRole("button"),
  ).toHaveCount(4);
});

async function openApi(page: Page): Promise<void> {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: "设置", exact: true })
    .tap();
  await expect(
    page.getByRole("navigation", { name: "设置分类" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "模型接入", exact: true }).tap();
  const methods = page.getByRole("group", { name: "选择接入方式" });
  await expect(methods.getByRole("button")).toHaveCount(4);
  const api = methods.getByRole("button", { name: "API 服务", exact: true });
  await expect(api).toHaveCSS("border-radius", "8px");
  await api.tap();
  await page.getByRole("tab", { name: "官方直连 API", exact: true }).tap();
  const form = page.locator(".provider-form");
  const address = form.getByLabel("接口地址", { exact: true });
  await expect(form.getByLabel("API Key", { exact: true })).toBeVisible();
  await expect(form.getByLabel("提供商", { exact: true })).toBeHidden();
  await expect(address).toBeVisible();
  await expect(address).toBeEditable();
  await expandProviderAdvanced(page);
  await expect(form.getByLabel("提供商", { exact: true })).toBeVisible();
}

test("手机分类与接入方式有返回层级，预设只展示一个当前步骤，草稿保留", async ({
  page,
}) => {
  await openApi(page);
  const dialog = page.getByRole("region", { name: "设置", exact: true });
  const channels = dialog.getByRole("tablist", {
    name: "4 大模型接入渠道",
  });
  await expect(channels).toBeVisible();
  await expect(channels.getByRole("tab")).toHaveCount(4);
  const authorization = channels.getByRole("tab", {
    name: "账号授权",
    exact: true,
  });
  await authorization.tap();
  await expect(
    dialog.getByRole("button", { name: "开始授权", exact: true }),
  ).toBeDisabled();
  await channels.getByRole("tab", { name: "API 服务", exact: true }).tap();
  await dialog.getByLabel("提供商", { exact: true }).fill("导航返回保留草稿");
  await dialog.getByRole("tab", { name: "官方直连 API", exact: true }).tap();
  await expect(dialog.getByLabel("提供商", { exact: true })).toHaveValue(
    "导航返回保留草稿",
  );
  await dialog.getByText("服务商预设与快速填入", { exact: true }).tap();
  const presets = dialog.locator(".provider-presets");
  await presets.getByLabel("搜索服务商", { exact: true }).fill("豆包");
  const doubao = presets
    .getByRole("listitem")
    .filter({ hasText: "豆包（火山方舟）" });
  await expect(doubao).toBeVisible();
  await doubao.getByRole("button", { name: "一键填入", exact: true }).tap();
  await expect(dialog.getByLabel("提供商", { exact: true })).toBeHidden();
  await expandProviderAdvanced(dialog);
  await expect(dialog.getByLabel("提供商", { exact: true })).toHaveValue(
    "豆包（火山方舟）",
  );
  await expect(presets.getByLabel("搜索服务商", { exact: true })).toHaveValue(
    "豆包",
  );
  await dialog.getByRole("button", { name: "返回设置分类", exact: true }).tap();
  const nav = dialog.getByRole("navigation", { name: "设置分类" });
  await expect(nav).toBeVisible();
  expect(
    await nav.evaluate((element) => element.scrollWidth - element.clientWidth),
  ).toBeLessThanOrEqual(1);
  await nav.getByRole("button", { name: "模型接入", exact: true }).tap();
  await dialog.getByRole("button", { name: "API 服务", exact: true }).tap();
  await dialog.getByRole("tab", { name: "官方直连 API", exact: true }).tap();
  await expandProviderAdvanced(dialog);
  await expect(dialog.getByLabel("提供商", { exact: true })).toHaveValue(
    "豆包（火山方舟）",
  );
});

test("待提交凭据事务期间返回、分类、预设和关闭都不能卸载操作", async ({
  page,
}) => {
  await openApi(page);
  const dialog = page.getByRole("region", { name: "设置", exact: true });
  const save = dialog.getByRole("button", { name: "保存连接", exact: true });
  await expect(save).toBeEnabled();
  await page.evaluate(() => {
    const state = window as Window & {
      __saveStarted?: boolean;
      __releaseSave?: () => void;
    };
    Object.assign(window, {
      __TAURI_INTERNALS__: {
        invoke: async (command: string, args: Record<string, unknown>) => {
          if (command === "credential_get") return null;
          if (command === "read_provider_config")
            return { status: "missing", revision: null, connections: [] };
          if (command === "commit_provider_connection") {
            state.__saveStarted = true;
            await new Promise<void>((resolve) => {
              state.__releaseSave = resolve;
            });
            return { revision: 1, credentialState: "saved" };
          }
          throw new Error(
            "Unexpected fixture IPC: " + command + String(Boolean(args)),
          );
        },
      },
    });
  });
  await dialog.getByLabel("提供商", { exact: true }).fill("Navigation fixture");
  await dialog
    .getByLabel("接口地址", { exact: true })
    .fill("https://navigation.example.test/v1");
  await dialog.getByLabel("模型名称", { exact: true }).fill("fixture-text");
  await dialog
    .getByLabel("API Key", { exact: true })
    .fill("fixture-navigation-key");
  await expect(save).toBeEnabled();
  await save.tap();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as Window & { __saveStarted?: boolean }).__saveStarted,
      ),
    )
    .toBe(true);
  await expect(
    dialog.getByRole("button", { name: "返回设置分类", exact: true }),
  ).toBeDisabled();
  await expect(
    dialog.getByRole("button", { name: "返回工作区", exact: true }),
  ).toBeDisabled();
  await expect(dialog.locator(".provider-status")).not.toContainText(
    "连接信息已保存。",
  );
  for (const item of await dialog.locator(".settings-nav-item").all())
    await expect(item).toBeDisabled();
  await expect(dialog.locator(".provider-presets > summary")).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await page.mouse.click(1, 1);
  await expect(dialog).toBeVisible();
  await page.evaluate(() =>
    (window as Window & { __releaseSave?: () => void }).__releaseSave?.(),
  );
  await expect(save).toBeEnabled();
  await expect(dialog.locator(".provider-status")).toContainText(
    "连接信息已保存。",
  );
  await expect(
    dialog.getByRole("button", { name: "返回设置分类", exact: true }),
  ).toBeEnabled();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "fixture-navigation-key",
  );
  await dialog.getByRole("button", { name: "返回工作区", exact: true }).tap();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "模型", exact: true }).tap();
  await expect(
    page.getByRole("menu", { name: "选择模型", exact: true }),
  ).toBeVisible();
});
