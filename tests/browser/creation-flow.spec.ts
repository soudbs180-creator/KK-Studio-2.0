import { expect, test, type Page } from "@playwright/test";
import {
  openOfficialApi,
  openConversationOptions,
  expandProviderAdvanced,
  selectHomeApiModel,
  selectHomeConversation,
} from "./helpers";
import {
  CREATION_STORAGE_KEY,
  emptySnapshot,
} from "../../src/features/creation/model";

async function seedHomeOutputCount(page: Page, outputCount: number) {
  const snapshot = emptySnapshot();
  snapshot.version = 3;
  snapshot.revision = Date.now();
  snapshot.homeDraft.outputCount = outputCount;
  // Seed the initial domain draft before the next app boot. Later reloads
  // retain newer task/asset state instead of reapplying this fixture.
  await page.addInitScript(
    ({ key, initial }) => {
      const current = JSON.parse(localStorage.getItem(key) ?? "null");
      if (!current || current.revision < initial.revision)
        localStorage.setItem(key, JSON.stringify(initial));
    },
    { key: CREATION_STORAGE_KEY, initial: snapshot },
  );
  await page.reload();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const request = indexedDB.deleteDatabase("kk-studio-next");
        request.onsuccess =
          request.onerror =
          request.onblocked =
            () => resolve();
      }),
  );
  await page.reload();
});

test("未配置 API 时首页仍默认 Codex，打开 API 接入保留草稿", async ({
  page,
}) => {
  const prompt = "一只在雨夜霓虹中奔跑的白兔";
  await page.getByLabel("创作提示词").fill(prompt);
  await expect(
    page.getByRole("button", { name: "开始创建项目" }),
  ).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "模型", exact: true }),
  ).toContainText("Codex 内置生图");
  await page.getByRole("button", { name: "模型", exact: true }).click();
  await page.getByRole("tab", { name: "图像生成", exact: true }).click();
  // Auto routing and built-in Codex remain available without a configured API.
  await expect(
    page.getByRole("menu", { name: "选择模型" }).getByRole("menuitemradio"),
  ).toHaveCount(2);
  await page.getByRole("button", { name: "模型接入…", exact: true }).click();
  await openOfficialApi(page);
  await expect(page.getByLabel("API Key", { exact: true })).toBeVisible();
  await expect(page.getByLabel("创作提示词")).toHaveValue(prompt);
});

test("首页权限模式询问可取消确认且输入仍保留", async ({ page }) => {
  await page.getByRole("button", { name: "模型", exact: true }).click();
  await page.getByRole("button", { name: "模型接入…", exact: true }).click();
  await openOfficialApi(page);
  await expandProviderAdvanced(page);
  await page.getByLabel("接口地址").fill("https://models.example.test/v1");
  await page.getByLabel("API Key", { exact: true }).fill("fixture-key");
  await page.getByLabel("模型名称").fill("image-test");
  await page.getByRole("button", { name: "保存连接", exact: true }).click();
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await selectHomeApiModel(page);
  const prompt = "需要用户确认才创建的项目";
  await page.getByLabel("创作提示词").fill(prompt);
  await selectHomeConversation(page);
  await page.getByRole("button", { name: /当前模式：自动/ }).click();
  await page
    .locator(".start-mode-popover")
    .getByRole("menuitemradio", { name: "询问" })
    .click();
  await expect(
    page.getByRole("button", { name: /当前模式：询问/ }),
  ).toBeVisible();
  await selectHomeApiModel(page);
  await page.getByRole("button", { name: "开始创建项目" }).click();
  await expect(page.getByRole("group", { name: "确认创建项目" })).toBeVisible();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.getByLabel("创作提示词")).toHaveValue(prompt);
});

test("输入栏扩展弹层先列内置 Skill，再可进入 Skill 目录", async ({ page }) => {
  await selectHomeConversation(page);
  // Contract since the local Skill registry: the app seeds built-in skills on
  // first open, so the start composer offers them directly instead of an empty
  // state. Catalog management still lives behind the browse entry.
  await page
    .getByRole("region", { name: "开始创作" })
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  const menu = page.getByRole("menu", { name: "扩展" });
  await expect(
    menu.getByRole("menuitem", { name: "镜头规划助手", exact: true }),
  ).toBeVisible();
  await page.getByRole("menuitem", { name: "浏览 Skill 目录" }).click();
  await expect(
    page.getByRole("heading", { name: "扩展", exact: true }),
  ).toBeVisible();
});

test("工作台消息属于当前项目，刷新后项目库可重新打开", async ({ page }) => {
  await page.route(
    "https://models.example.test/v1/images/generations",
    async (route) =>
      route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            {
              b64_json:
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
            },
          ],
        }),
      }),
  );
  await page.getByRole("button", { name: "模型", exact: true }).click();
  await page
    .getByRole("menu")
    .getByRole("button", { name: "模型接入…", exact: true })
    .click();
  await openOfficialApi(page);
  await expandProviderAdvanced(page);
  await page.getByLabel("接口地址").fill("https://models.example.test/v1");
  await page.getByLabel("API Key", { exact: true }).fill("test-key");
  await page.getByLabel("模型名称").fill("image-test");
  await page.getByRole("button", { name: "保存连接", exact: true }).click();
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await selectHomeApiModel(page);
  await page.getByLabel("创作提示词").fill("项目隔离检查");
  await page.getByRole("button", { name: "开始创建项目" }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect(page.locator(".workspace-content:not([hidden])")).toBeVisible();
  // This exercises sequential edits and persistence. The workspace opens before
  // the first provider result is archived; a second task is rejected while busy.
  await expect(page.locator(".project-task-succeeded")).toHaveCount(1);
  await openConversationOptions(page);
  await page.getByLabel("执行方式").selectOption("direct");
  await page.getByLabel("对话内容").fill("第二次修改要求");
  await page.getByRole("button", { name: "发送消息" }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect(page.locator(".message-bubble")).toHaveCount(2);
  await expect(page.locator(".project-save-state")).toContainText("已保存");
  await page.reload();
  await page
    .getByRole("button", { name: "项目库", description: "项目库" })
    .click();
  const card = page
    .locator(".project-library-card")
    .filter({ hasText: "项目隔离检查" });
  await expect(card).toBeVisible();
  await card.click();
  await expect(page.locator(".workspace-content:not([hidden])")).toBeVisible();
  await expect(page.locator(".conversation-messages")).toContainText(
    "第二次修改要求",
  );
});

test("首页加号添加图片并支持删除，模型入口是本次创作选择器", async ({
  page,
}) => {
  const chooser = page
    .getByRole("region", { name: "开始创作" })
    .locator('input[type="file"]');
  await chooser.setInputFiles("public/fixtures/demo/blue-hour.png");
  await expect(page.getByLabel("已添加的参考素材")).toBeVisible();
  await expect(page.getByRole("button", { name: /移除素材/ })).toBeVisible();
  await page.getByRole("button", { name: "移除素材 blue-hour.png" }).click();
  await expect(page.getByLabel("已添加的参考素材")).toHaveCount(0);
  await page.getByRole("button", { name: "模型", exact: true }).click();
  await expect(page.getByRole("menu", { name: "选择模型" })).toContainText(
    "Codex 内置生图",
  );
  await page.getByRole("tab", { name: "图像生成", exact: true }).click();
  await expect(
    page.getByRole("menu", { name: "选择模型" }).getByRole("menuitemradio"),
  ).toHaveCount(2);
});

test("配置连接后图片任务使用 provider 响应回填结果节点", async ({ page }) => {
  await page.route(
    "https://models.example.test/v1/images/generations",
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          data: [
            {
              b64_json:
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
            },
          ],
        }),
      });
    },
  );
  await page.getByRole("button", { name: "模型", exact: true }).click();
  await page
    .getByRole("menu")
    .getByRole("button", { name: "模型接入…", exact: true })
    .click();
  await openOfficialApi(page);
  await expandProviderAdvanced(page);
  await page.getByLabel("接口地址").fill("https://models.example.test/v1");
  await page.getByLabel("API Key", { exact: true }).fill("test-key");
  await page.getByLabel("模型名称").fill("image-test");
  await page.getByRole("button", { name: "保存连接", exact: true }).click();
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await selectHomeApiModel(page);
  await page.getByLabel("创作提示词").fill("provider 回填测试");
  await page.getByRole("button", { name: "开始创建项目" }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect(page.locator(".project-task-succeeded")).toContainText("已完成");
  await expect(
    page.locator("article.canvas-media-card[data-source=provider]"),
  ).toHaveCount(1);
});

test("批量数量会随请求发送并归档多个 provider 结果", async ({ page }) => {
  await seedHomeOutputCount(page, 4);
  let requestedCount = 0;
  const pixel =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  await page.route(
    "https://models.example.test/v1/images/generations",
    async (route) => {
      const body = route.request().postDataJSON() as { n?: number };
      requestedCount = body.n ?? 0;
      expect(route.request().headers()["idempotency-key"]).toMatch(
        /^project-.*-generation-/,
      );
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          data: [{ b64_json: pixel }, { b64_json: pixel }],
        }),
      });
    },
  );
  await page.getByRole("button", { name: "模型", exact: true }).click();
  await page
    .getByRole("menu")
    .getByRole("button", { name: "模型接入…", exact: true })
    .click();
  await openOfficialApi(page);
  await expandProviderAdvanced(page);
  await page.getByLabel("接口地址").fill("https://models.example.test/v1");
  await page.getByLabel("API Key", { exact: true }).fill("test-key");
  await page.getByLabel("模型名称").fill("image-test");
  await page.getByRole("button", { name: "保存连接", exact: true }).click();
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await selectHomeApiModel(page);
  await page.getByLabel("创作提示词").fill("批量结果归档测试");
  await page.getByRole("button", { name: "开始创建项目" }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect(page.locator(".project-task-partial")).toContainText("部分完成");
  await expect(
    page.locator('article.canvas-media-card[data-source="provider"]'),
  ).toHaveCount(2);
  expect(requestedCount).toBe(4);
});

test("M1 生产任务的多分片图片批次通过既有队列按各自请求键落盘", async ({
  page,
}) => {
  await seedHomeOutputCount(page, 4);
  const keys = new Set<string>();
  const pixel =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  await page.route(
    "https://models.example.test/v1/images/generations",
    async (route) => {
      expect(route.request().postDataJSON()).toMatchObject({
        model: "dall-e-3",
        n: 1,
      });
      const id = route.request().headers()["idempotency-key"];
      expect(id).toMatch(/^project-.*-generation-/);
      expect(keys.has(id)).toBe(false);
      keys.add(id);
      await route.fulfill({ json: { data: [{ b64_json: pixel }] } });
    },
  );
  await page.getByRole("button", { name: "模型", exact: true }).click();
  await page
    .getByRole("menu")
    .getByRole("button", { name: "模型接入…", exact: true })
    .click();
  await openOfficialApi(page);
  await expandProviderAdvanced(page);
  await page.getByLabel("接口地址").fill("https://models.example.test/v1");
  await page.getByLabel("API Key", { exact: true }).fill("test-key");
  await page.getByLabel("模型名称").fill("dall-e-3");
  await page.getByRole("button", { name: "保存连接", exact: true }).click();
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await selectHomeApiModel(page, "dall-e-3");
  await page.getByLabel("创作提示词").fill("M1 生产分片队列");
  await page.getByRole("button", { name: "开始创建项目" }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect(
    page.locator('article.canvas-media-card[data-source="provider"]'),
  ).toHaveCount(4);
  expect(keys.size).toBe(4);
});

test("运行中的图片任务可取消并停留在当前项目", async ({ page }) => {
  let submitted = false;
  await page.route("https://models.example.test/v1/images/generations", () => {
    submitted = true;
    return new Promise(() => {
      // The browser request is expected to be aborted by the cancel action.
    });
  });
  await page.getByRole("button", { name: "模型", exact: true }).click();
  await page
    .getByRole("menu")
    .getByRole("button", { name: "模型接入…", exact: true })
    .click();
  await openOfficialApi(page);
  await expandProviderAdvanced(page);
  await page.getByLabel("接口地址").fill("https://models.example.test/v1");
  await page.getByLabel("API Key", { exact: true }).fill("test-key");
  await page.getByLabel("模型名称").fill("image-test");
  await page.getByRole("button", { name: "保存连接", exact: true }).click();
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await selectHomeApiModel(page);
  await page.getByLabel("创作提示词").fill("取消任务测试");
  await page.getByRole("button", { name: "开始创建项目" }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect(page.locator(".project-task-running")).toBeVisible();
  await expect.poll(() => submitted).toBe(true);
  await page
    .locator(".canvas-hud-left")
    .getByRole("button", { name: "取消", exact: true })
    .click();
  // Once the Provider request has started, aborting the browser fetch cannot
  // prove that the Provider did not accept it. The task must be fenced as
  // unknown instead of appearing safely retryable.
  await expect(page.locator(".project-task-unknown")).toContainText(
    "受理状态不明",
  );
});

test("工作台未发送的输入和附件随项目保存，切换回来仍可继续", async ({
  page,
}) => {
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await openConversationOptions(page);
  await page.getByLabel("执行方式").selectOption("direct");
  await page.getByLabel("对话内容").fill("先保存这段工作台草稿");
  await page
    .locator('.chat-composer input[type="file"]')
    .setInputFiles("public/fixtures/demo/blue-hour.png");
  await expect(page.getByLabel("已添加的参考素材")).toBeVisible();
  await expect(page.getByLabel("对话内容")).toHaveValue("先保存这段工作台草稿");
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page
    .locator(".project-library-card")
    .filter({ hasText: "未命名项目" })
    .click();
  await expect(page.getByLabel("对话内容")).toHaveValue("先保存这段工作台草稿");
  await expect(page.getByLabel("已添加的参考素材")).toBeVisible();
});
