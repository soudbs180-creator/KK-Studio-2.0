import { addNodeChoice } from "../support/addNodeChoice.mjs";
import { expect, test, type Page } from "@playwright/test";
import {
  openOfficialApi,
  expandProviderAdvanced,
  waitForConversationPanelSettled,
} from "./helpers";
import { createServer } from "node:http";

const endpoint = "http://127.0.0.1:19432/v1/chat/completions";
const delta = (text: string) =>
  `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`;
function resultText(page: Page) {
  return page
    .locator('[data-source="provider"][data-kind="text"]')
    .getByRole("textbox", { name: "画布文本" });
}
async function setup(
  page: Page,
  configured = true,
  baseUrl = "http://127.0.0.1:19432/v1",
) {
  await page.goto("/");
  if (configured) {
    await page.getByRole("button", { name: "模型", exact: true }).click();
    await page
      .getByRole("menu")
      .getByRole("button", { name: "模型接入…", exact: true })
      .click();
    await openOfficialApi(page);
    await expandProviderAdvanced(page);
    await page.getByLabel("接口地址").fill(baseUrl);
    await page.getByLabel("API Key", { exact: true }).fill("fixture-text-key");
    await page.getByLabel("模型名称").fill("gpt-text-test");
    await page.getByRole("button", { name: "保存连接", exact: true }).click();
    await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  }
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await waitForConversationPanelSettled(page);
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await addNodeChoice(page, "文本");
  const source = page
    .locator('.canvas-node[data-node-id^="added-text-"]')
    .first();
  const editor = page
    .getByTestId("infinite-canvas")
    .getByTestId("text-composer");
  await editor.getByLabel("文案提示词").fill("给这件产品写一句中文介绍");
  return { source, editor };
}

test("文本节点只用真实连接，缺配置明确禁用并保留草稿", async ({ page }) => {
  const { editor } = await setup(page, false);
  await expect(editor.getByRole("button", { name: "生成文案" })).toBeDisabled();
  await expect(editor).toContainText("请先在设置中配置文本模型连接");
  await expect(
    page.locator('[data-source="demo"][data-kind="text"]'),
  ).toHaveCount(0);
});

test("文本节点选模忽略旧的图像生成筛选", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "kk:model-picker:canvas-text",
      JSON.stringify({ capability: "image", pins: {} }),
    );
  });
  const { editor } = await setup(page);
  await editor.getByRole("button", { name: "画布模型", exact: true }).click();
  const menu = editor.getByRole("menu", { name: "选择模型" });
  await expect(menu.getByText("文本", { exact: true })).toBeVisible();
  await expect(
    menu.getByRole("menuitemradio", { name: /^gpt-text-test/ }),
  ).toBeEnabled();
});

test("文本请求经真实产品链生成中文、保存并在刷新后恢复", async ({ page }) => {
  let requests = 0;
  await page.route(endpoint, async (route) => {
    requests++;
    expect(route.request().postDataJSON()).toEqual({
      model: "gpt-text-test",
      messages: [{ role: "user", content: "给这件产品写一句中文介绍" }],
      stream: true,
      stream_options: { include_usage: true },
    });
    expect(route.request().headers()["authorization"]).toBe(
      "Bearer fixture-text-key",
    );
    expect(route.request().headers()["idempotency-key"]).toBeTruthy();
    await route.fulfill({
      contentType: "text/event-stream",
      body:
        delta("你好，") +
        delta("这是实际协议返回的文案。") +
        "data: [DONE]\n\n",
    });
  });
  const { editor } = await setup(page);
  await editor.getByRole("button", { name: "生成文案" }).click();
  const result = resultText(page);
  await expect(result).toHaveValue("你好，这是实际协议返回的文案。");
  await expect(page.locator(".project-save-state")).toContainText("已保存");
  expect(requests).toBe(1);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "画布缩放" }).click();
  await page.getByRole("menuitem", { name: "适应视图" }).click();
  await expect(result).toBeInViewport();
  await result.screenshot({
    path: test
      .info()
      .outputPath("changes/2026-09-21-text-and-rule-audit/text-result.png"),
  });
  await page.screenshot({
    path: test
      .info()
      .outputPath("changes/2026-09-21-text-and-rule-audit/text-preview.png"),
  });
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.locator(".project-library-card").first().click();
  await expect(result).toHaveValue("你好，这是实际协议返回的文案。");
  expect(requests).toBe(1);
});

test("长文案可编辑保存并刷新恢复，不覆盖提示词或截断正文", async ({ page }) => {
  const original = "完整文案".repeat(1200);
  const edited = `${original}用户修改`;
  await page.route(endpoint, (route) =>
    route.fulfill({
      contentType: "text/event-stream",
      body: delta(original) + "data: [DONE]\n\n",
    }),
  );
  const { editor } = await setup(page);
  await expect(editor.getByLabel("文案提示词")).toHaveAttribute(
    "maxlength",
    "4000",
  );
  await editor.getByRole("button", { name: "生成文案" }).click();
  const result = resultText(page);
  await expect(result).toHaveValue(original);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "画布缩放" }).click();
  await page.getByRole("menuitem", { name: "适应视图" }).click();
  await page.getByRole("group", { name: /^文案结果 1，/ }).press("Enter");
  await expect(result).toBeEditable();
  await result.fill("字".repeat(11000));
  await expect(result).toHaveValue(original);
  await expect
    .poll(() =>
      result.evaluate((el) => (el as HTMLTextAreaElement).validationMessage),
    )
    .toContain("32 KiB");
  await result.fill(edited);
  await expect(result).toHaveValue(edited);
  await expect(page.locator(".project-save-state")).toContainText("已保存");
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.locator(".project-library-card").first().click();
  await expect(result).toHaveValue(edited);
  await page.getByRole("group", { name: /^新文案卡片，/ }).press("Enter");
  await expect(editor.getByLabel("文案提示词")).toHaveValue(
    "给这件产品写一句中文介绍",
  );
});

test("文本排队期间删除来源节点，异步检查完成后也不得发送", async ({ page }) => {
  let requests = 0;
  await page.route(endpoint, (route) => {
    requests++;
    return route.abort();
  });
  const { source, editor } = await setup(page);
  await page.evaluate(() => {
    const original = crypto.subtle.digest.bind(crypto.subtle);
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    Object.assign(window, { releaseTextHash: release, textHashStarted: false });
    crypto.subtle.digest = async (...args) => {
      Object.assign(window, { textHashStarted: true });
      await held;
      return original(...args);
    };
  });
  await editor.getByRole("button", { name: "生成文案" }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { textHashStarted: boolean }).textHashStarted,
      ),
    )
    .toBe(true);
  await source.focus();
  await page.keyboard.press("Delete");
  await expect(source).toHaveCount(0);
  await page.evaluate(() =>
    (window as unknown as { releaseTextHash: () => void }).releaseTextHash(),
  );
  await expect(page.locator(".project-save-state")).toContainText("已保存");
  await expect(page.getByRole("region", { name: "无限画布" })).toBeVisible();
  expect(requests).toBe(0);
});

for (const [label, body] of [
  ["断流", delta("不完整片段")],
  ["空响应", "data: [DONE]\n\n"],
]) {
  test(`文本${label}不得伪装成功或自动重复请求`, async ({ page }) => {
    let requests = 0;
    await page.route(endpoint, async (route) => {
      requests++;
      await route.fulfill({ contentType: "text/event-stream", body });
    });
    const { editor } = await setup(page);
    await editor.getByRole("button", { name: "生成文案" }).click();
    await expect(editor).toContainText("受理状态不明");
    await expect(
      page.locator('[data-source="provider"][data-kind="text"]'),
    ).toHaveCount(0);
    expect(requests).toBe(1);
  });
}

test("文本 HTTP 拒绝可以修正后重试，失败正文不会泄漏", async ({ page }) => {
  await page.route(endpoint, (route) =>
    route.fulfill({ status: 400, body: "private-provider-error" }),
  );
  const { editor } = await setup(page);
  await editor.getByRole("button", { name: "生成文案" }).click();
  await expect(editor).toContainText("HTTP 400");
  await expect(page.locator("body")).not.toContainText(
    "private-provider-error",
  );
  await expect(
    page.locator('[data-source="provider"][data-kind="text"]'),
  ).toHaveCount(0);
});

test("文本离线时保留输入且不发送请求", async ({ page, context }) => {
  let requests = 0;
  await page.route(endpoint, (route) => {
    requests++;
    return route.abort();
  });
  const { editor } = await setup(page);
  await context.setOffline(true);
  await editor.getByRole("button", { name: "生成文案" }).click();
  await expect(editor).toContainText("当前离线");
  await expect(editor.getByLabel("文案提示词")).toHaveValue(
    "给这件产品写一句中文介绍",
  );
  expect(requests).toBe(0);
});

test("文本受理后取消保持 unknown，迟到内容不发布成功结果", async ({ page }) => {
  let started = false;
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(endpoint, async (route) => {
    started = true;
    await hold;
    await route
      .fulfill({
        contentType: "text/event-stream",
        body: delta("迟到文本") + "data: [DONE]\n\n",
      })
      .catch(() => undefined);
  });
  const { editor } = await setup(page);
  await editor.getByRole("button", { name: "生成文案" }).click();
  await expect.poll(() => started).toBe(true);
  await editor.getByRole("button", { name: "取消文案生成" }).click();
  release();
  await expect(editor).toContainText("受理状态不明");
  await expect(editor.getByRole("button", { name: "生成文案" })).toBeDisabled();
  await expect(
    page.locator('[data-source="provider"][data-kind="text"]'),
  ).toHaveCount(0);
});

test("本机真实 HTTP SSE 在完成前显示流式草稿，完整结束后才保存结果", async ({
  page,
}) => {
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const server = createServer(async (request, response) => {
    response.setHeader("Access-Control-Allow-Origin", "*");
    response.setHeader(
      "Access-Control-Allow-Headers",
      "authorization,content-type,idempotency-key",
    );
    if (request.method === "OPTIONS") {
      response.writeHead(204);
      response.end();
      return;
    }
    response.writeHead(200, { "Content-Type": "text/event-stream" });
    response.write(delta("第一段中文正在流式生成"));
    await pending;
    response.end(delta("，完整结束。") + "data: [DONE]\n\n");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("fixture server missing port");
    const { source, editor } = await setup(
      page,
      true,
      `http://127.0.0.1:${address.port}/v1`,
    );
    await editor.getByRole("button", { name: "生成文案" }).click();
    await expect(source.getByRole("textbox", { name: "画布文本" })).toHaveValue(
      "第一段中文正在流式生成",
    );
    await expect(
      page.locator('[data-source="provider"][data-kind="text"]'),
    ).toHaveCount(0);
    await expect(
      editor.getByRole("button", { name: "取消文案生成" }),
    ).toBeEnabled();
    finish();
    await expect(resultText(page)).toHaveValue(
      "第一段中文正在流式生成，完整结束。",
    );
  } finally {
    finish();
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
