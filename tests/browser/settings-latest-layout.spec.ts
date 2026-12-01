import { openOfficialApi } from "./helpers";
import { expect, test, type Page } from "@playwright/test";

async function openSection(page: Page, name: string) {
  await expect(
    page.getByRole("region", { name: "设置", exact: true }),
  ).toBeVisible();
  const back = page.getByRole("button", { name: "返回设置分类", exact: true });
  if (
    page.viewportSize()!.width <= 767 &&
    (await page.locator(".settings-panel").getAttribute("data-navigation")) ===
      "detail"
  )
    await back.click();
  await page
    .getByRole("navigation", { name: "设置分类" })
    .getByRole("button", { name, exact: true })
    .click();
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("桌面通用设置首屏完整显示创作偏好", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  const panel = page.locator(".settings-panel");
  await expect(panel).toHaveCSS("width", "816px");
  await expect(panel).toHaveCSS("height", "674px");
  await page.screenshot({ path: info.outputPath("general-settings.png") });
  await expect(panel.locator("#historyLimit-description")).toBeInViewport({
    ratio: 1,
  });
  await expect(panel.locator(".settings-watermark-row")).toBeInViewport({
    ratio: 1,
  });
});

for (const width of [390, 1099, 1920]) {
  test(`当前Pen网络分组和使用说明保持真实内容 ${width}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 1080 });
    await page.goto("/");
    await page.getByRole("button", { name: "打开设置", exact: true }).click();
    await openSection(page, "网络与代理");
    const panel = page.locator(".settings-panel");
    const groups = panel.locator(
      '[data-pencil-node="v26Qv"] .pen-settings-group',
    );
    await expect(groups.locator(":scope > h3")).toHaveText([
      "连接方式",
      "请求策略",
    ]);
    const diagnostics = panel.getByRole("button", {
      name: "运行诊断",
      exact: true,
    });
    await page.route(
      "https://api.github.com/repos/soudbs180-creator/KK-Studio-2.0/releases/latest",
      (route) => route.fulfill({ status: 204 }),
    );
    await diagnostics.click();
    await expect(
      panel.getByRole("status").filter({ hasText: "HTTP 204" }),
    ).toBeVisible();
    const timeout = panel.getByRole("combobox", { name: "超时时间" });
    await timeout.selectOption("30");
    await expect(timeout).toHaveValue("30");
    const proxy = panel.getByText("本地转发代理", { exact: true });
    await proxy.click();
    await expect(panel.getByText(/npm run proxy/)).toBeVisible();
    await proxy.click();
    await panel.getByText("网页本机仓库连接", { exact: true }).click();
    await expect(
      panel.getByRole("heading", { name: "网页本机伴随服务", exact: true }),
    ).toBeVisible();
    await panel.getByText("网页本机仓库连接", { exact: true }).click();
    expect(
      await panel
        .locator(".settings-content")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await panel.screenshot({
      path: info.outputPath(`settings-network-${width}.png`),
    });
  });
}

for (const width of [390, 801, 1099, 1920]) {
  test(`长连接名称保留完整名称且不挤压操作 ${width}`, async ({ page }) => {
    const providerName = "A".repeat(120);
    const serverName = "M".repeat(120);
    await page.addInitScript(
      ({ providerName, serverName }) => {
        localStorage.setItem(
          "kk-studio-next:provider-connections:v1",
          JSON.stringify([
            {
              id: "layout-provider",
              provider: "Layout fixture",
              kind: "user_byok",
              displayName: providerName,
              baseUrl: "https://layout.example.test/v1",
              credentialRef: "layout_ref",
              model: "layout-image",
              capabilities: {
                modalities: ["image"],
                operations: ["generate"],
                async: false,
              },
              state: "active",
              concurrencyLimit: 2,
            },
          ]),
        );
        localStorage.setItem(
          "kk-studio-next:model-provider:v1",
          JSON.stringify({
            version: 1,
            name: "Layout fixture",
            baseUrl: "https://layout.example.test/v1",
            model: "layout-image",
            connectionId: "layout-provider",
          }),
        );
        localStorage.setItem(
          "kk-studio-next:mcp-servers:v1",
          JSON.stringify([
            {
              id: "layout-mcp",
              name: serverName,
              transport: "streamable_http",
              endpoint: "https://layout.example.test/mcp",
              enabled: true,
            },
          ]),
        );
      },
      { providerName, serverName },
    );
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.getByRole("button", { name: "打开设置", exact: true }).click();
    await openSection(page, "模型接入");
    const content = page.locator(".settings-content");
    const row = content.locator(
      ".saved-connections-list .saved-connection-row",
    );
    await expect(row.locator("strong")).toHaveText(providerName);
    await expect(row.locator("strong")).toHaveAttribute("title", providerName);
    const actionBounds = await row.evaluate((el) => {
      const configure = el.querySelector(
        '[data-kk-action="settings.providers.configure"]',
      )!;
      const more = el.querySelector(
        '[data-kk-action="settings.providers.more"]',
      )!;
      const name = el.querySelector("strong")!.getBoundingClientRect();
      return {
        labelGap: configure.getBoundingClientRect().left - name.right,
        lastEdge:
          more.getBoundingClientRect().right - el.getBoundingClientRect().right,
        hitWidth: getComputedStyle(more, "::before").width,
      };
    });
    expect(actionBounds.labelGap).toBeGreaterThanOrEqual(16);
    expect(actionBounds.lastEdge).toBeLessThanOrEqual(0);
    expect(actionBounds.hitWidth).toBe("44px");
    expect(
      await content.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBe(0);
    await openOfficialApi(page);
    const provider = page.locator(".provider-connection-list [role=listitem]");
    await expect(provider.locator("strong")).toHaveAttribute(
      "title",
      providerName,
    );
    expect(
      await provider.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    expect(
      await content.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await openSection(page, "扩展与工具");
    await page
      .getByRole("button", { name: "配置 MCP 连接", exact: true })
      .click();
    const server = page.locator(".settings-mcp-server");
    await expect(server.locator("strong").first()).toHaveAttribute(
      "title",
      serverName,
    );
    expect(
      await server.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    const overlap = await server.evaluate((el) => {
      const title = el.querySelector("strong")!.getBoundingClientRect();
      const actions = el
        .querySelector(".settings-mcp-server-actions")!
        .getBoundingClientRect();
      return (
        Math.max(
          0,
          Math.min(title.right, actions.right) -
            Math.max(title.left, actions.left),
        ) *
        Math.max(
          0,
          Math.min(title.bottom, actions.bottom) -
            Math.max(title.top, actions.top),
        )
      );
    });
    expect(overlap).toBe(0);
    expect(
      await content.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await expect(
      server.getByRole("button", { name: "连接", exact: true }),
    ).toBeEnabled();
  });
}

for (const width of [779, 800, 801, 1099]) {
  test(`通用设置和扩展管理适应内容栏 ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await page.getByRole("button", { name: "打开设置", exact: true }).click();
    await openSection(page, "通用设置");
    const content = page.locator(".settings-content");
    expect(
      await content.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    await openSection(page, "扩展与工具");
    const extensions = page.locator(".pen-settings-group").filter({
      has: page.getByRole("heading", { name: "扩展管理", exact: true }),
    });
    expect(
      await extensions.evaluate(
        (el) =>
          el.getBoundingClientRect().right -
          el.closest(".settings-content")!.getBoundingClientRect().right,
      ),
    ).toBeLessThanOrEqual(1);
  });
}

for (const width of [779, 800]) {
  test(`保存提示避让底部分类栏 ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 643 });
    await page.goto("/");
    await page.getByRole("button", { name: "打开设置", exact: true }).click();
    await page
      .getByRole("radiogroup", { name: "主题外观" })
      .getByRole("radio", { name: "浅色", exact: true })
      .check();
    const feedback = page.locator(".settings-feedback");
    await expect(feedback).toBeVisible();
    const visible = await feedback.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const nav = document
        .querySelector(".settings-sidebar")!
        .getBoundingClientRect();
      return {
        separate: b.bottom <= nav.top,
        hit: !!document
          .elementFromPoint(b.left + 20, b.top + b.height / 2)
          ?.closest(".settings-feedback"),
      };
    });
    expect(visible).toEqual({ separate: true, hit: true });
  });
}

test("连接保存与模型能力保存范围明确，连接操作紧邻表单", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  await openSection(page, "模型接入");
  await page.getByRole("button", { name: "API 服务", exact: true }).click();
  await openOfficialApi(page);
  const form = page.locator(".provider-form");
  const advanced = form
    .locator("details.settings-usage-guide")
    .filter({ hasText: "展开连接名称与模型" });
  await expect(advanced).not.toHaveAttribute("open", "");
  await expect(form.getByLabel("接口地址", { exact: true })).toBeEditable();
  await expect(
    form.getByLabel("API Key", { exact: true }),
  ).toHaveAccessibleDescription(/网页密钥仅保留在当前会话内/);
  await advanced.locator("summary").click();
  await expect(advanced).toHaveAttribute("open", "");
  await form.getByLabel("模型名称", { exact: true }).fill("image-fixture");
  const save = form.getByRole("button", { name: "保存连接", exact: true });
  await expect(save).toBeVisible();
  await save.scrollIntoViewIfNeeded();
  await expect(save).toBeInViewport();
  expect(
    await save.evaluate((el) => {
      const catalog = el
        .closest("form")!
        .querySelector(".provider-model-catalog")!;
      return !!(
        el.compareDocumentPosition(catalog) & Node.DOCUMENT_POSITION_FOLLOWING
      );
    }),
  ).toBe(true);
  await expect(
    form.getByRole("button", { name: "刷新模型列表", exact: true }),
  ).toHaveCount(0);
  await expect(
    form.getByRole("button", { name: "测试连接并刷新模型", exact: true }),
  ).toHaveCount(1);
  await expect(
    form.getByRole("button", { name: "保存此模型参数声明", exact: true }),
  ).toHaveCount(0);
});

test("设置UI保持紧凑面板、绿色主题及手机分级导航", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  const shell = page.locator(".settings-panel");
  await expect(shell).toHaveCSS("border-radius", "20px");
  await expect(shell.locator("..").locator("..")).not.toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  expect((await shell.boundingBox())!.width).toBe(
    816, // Pen hgib1, --kk-settings-general-shell-width
  );
  expect((await page.locator(".settings-sidebar").boundingBox())!.width).toBe(
    248, // --kk-settings-nav-width
  );
  await openSection(page, "模型接入");
  await page.getByRole("button", { name: "API 服务", exact: true }).click();
  const channels = page.getByRole("tablist", { name: "4 大模型接入渠道" });
  await expect(channels).toBeVisible();
  await expect(
    channels.getByRole("tab", { name: "API 服务", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    page
      .getByRole("tablist", { name: "API 服务类型" })
      .getByRole("tab", { name: "官方直连 API", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await page.setViewportSize({ width: 390, height: 844 });
  const back = page.getByRole("button", { name: "返回设置分类", exact: true });
  await expect(back).toBeVisible();
  await back.click();
  await expect(
    page.getByRole("navigation", { name: "设置分类" }),
  ).toBeVisible();
  await expect(page.locator(".settings-content")).toBeHidden();
});
