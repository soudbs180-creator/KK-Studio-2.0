import { chooseCliTool } from "./helpers";
import {
  openOfficialApi,
  openModelChannel,
  openConversationOptions,
} from "./helpers";
import { test, expect } from "@playwright/test";

test("Gemini CLI login mode: configure, connect and chat through the local bridge without API key", async ({
  page,
}) => {
  const chats: Record<string, unknown>[] = [];
  await page.route("http://127.0.0.1:1424/**", async (route) => {
    const url = route.request().url();
    if (url.endsWith("/status"))
      return route.fulfill({
        json: {
          installed: true,
          version: "1.2.3",
          login: true,
          loginStatus: "verified",
        },
      });
    const body = route.request().postDataJSON();
    chats.push(body);
    await route.fulfill({
      json: {
        text: `CLI fixture reply ${chats.length}`,
        sessionId: `cli-session-${chats.length}`,
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  await page.getByRole("button", { name: "模型接入", exact: true }).click();
  await openOfficialApi(page);
  await openModelChannel(page, "CLI 直连");
  await chooseCliTool(page, "Gemini CLI");
  await page.getByRole("button", { name: "保存登录方式", exact: true }).click();
  await expect(
    page.getByText("已切换为 Gemini CLI 登录方式", { exact: false }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "检测 Gemini CLI", exact: true })
    .click();
  await expect(page.getByText(/Gemini CLI 已验证（1.2.3）/)).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("kk-google-login-mode")),
  ).toBe("cli");
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();

  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await openConversationOptions(page);
  await page.getByLabel("执行方式", { exact: true }).selectOption("google");
  await expect(
    page.getByText("通过本机 Gemini CLI（Google 账号登录）免 API Key 对话。", {
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "连接 Google Gemini", exact: true })
    .click();
  await expect(
    page.getByText("Google Gemini · 已连接", { exact: true }),
  ).toBeVisible();

  const model = "gemini-cli-fixture-custom";
  await page.getByRole("button", { name: "Google 模型", exact: true }).click();
  await page.getByLabel("搜索或输入 Google 型号", { exact: true }).fill(model);
  await page
    .getByLabel("搜索或输入 Google 型号", { exact: true })
    .press("Enter");
  await expect(
    page.getByRole("button", { name: "Google 模型", exact: true }),
  ).toHaveAttribute("title", model);

  const input = page.getByPlaceholder(
    "和 Google 聊天（Gemini CLI 通道，仅文字）",
  );
  await input.fill("Hello CLI");
  await page.getByRole("button", { name: "发送消息", exact: true }).click();
  await expect(
    page.getByText("CLI fixture reply 1", { exact: true }),
  ).toBeVisible();
  await input.fill("Again");
  await page.getByRole("button", { name: "发送消息", exact: true }).click();
  await expect(
    page.getByText("CLI fixture reply 2", { exact: true }),
  ).toBeVisible();
  expect(chats[0]).toMatchObject({ prompt: "Hello CLI", model });
  expect(chats[1]).toMatchObject({
    prompt: "Again",
    resumeSessionId: "cli-session-1",
    model,
  });

  const output = page.getByLabel("Google 输出", { exact: true });

  await expect(output.locator('option[value="image"]')).toHaveAttribute(
    "disabled",
    /.*/,
  );
  await expect(
    page.getByText("Gemini CLI 通道仅支持对话；生图请改用 API Key 登录方式。", {
      exact: true,
    }),
  ).toBeVisible();
});
