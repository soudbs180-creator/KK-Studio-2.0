import { expect, test, type Page } from "@playwright/test";
import type { CreationTask } from "../../packages/creation-contracts/creation.ts";
import {
  emptyMobileSnapshot,
  newMobileDraft,
  type MobileSnapshot,
} from "../../mobile/src/core/mobileModel.ts";
import { parseSnapshot } from "../../mobile/src/storage/validation.ts";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
test.beforeEach(async ({ baseURL, context }) => {
  test.skip(
    !baseURL || new URL(baseURL).hostname !== "127.0.0.1",
    "Local isolated browser only",
  );
  expect((await context.storageState()).origins).toEqual([]);
  await context.route("**/*", (route) =>
    new URL(route.request().url()).origin === baseURL
      ? route.continue()
      : route.abort(),
  );
});

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

async function savedSnapshot(page: Page, seed?: MobileSnapshot) {
  return page.evaluate(
    (next) =>
      new Promise<MobileSnapshot>((resolve, reject) => {
        const open = indexedDB.open("kk-mobile-creation-v1", 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(
            "snapshots",
            next ? "readwrite" : "readonly",
          );
          const store = tx.objectStore("snapshots");
          if (next) store.put(JSON.stringify(next), "local-browser-v1");
          const read = store.get("local-browser-v1");
          tx.onerror = () => reject(tx.error);
          tx.oncomplete = () => {
            db.close();
            resolve(JSON.parse(read.result));
          };
        };
      }),
    seed,
  );
}

test("Pen 手机记忆写入真实数据，刷新后按作用域读回", async ({ page }, info) => {
  await page.goto("/mobile/settings?section=memory");
  await button(page, "新建记忆").tap();
  const sheet = page.getByRole("dialog");
  const create = sheet.getByRole("button", { name: "新建", exact: true });
  const field = sheet.getByRole("textbox", { name: "记忆内容" });
  await expect(create).toBeDisabled();
  await sheet
    .getByRole("button", { name: "用户（跨项目）", exact: true })
    .tap();
  await expect(
    sheet.getByRole("button", { name: "当前项目", exact: true }),
  ).toBeDisabled();
  await expect(
    sheet.getByRole("button", { name: "当前会话", exact: true }),
  ).toBeDisabled();
  const memo = "分镜输出按场景整理";
  await field.fill(memo);
  await sheet.getByRole("button", { name: "取消", exact: true }).tap();
  await button(page, "新建记忆").tap();
  await expect(field).toHaveValue(memo);
  await expect(
    sheet.getByText(`${memo.length} / 200`, { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("mobile-memory-create.png"),
    animations: "disabled",
  });
  await create.tap();
  await expect(sheet).toHaveCount(0);
  expect((await savedSnapshot(page)).manualMemories).toMatchObject([
    {
      content: memo,
      scope: "global",
      memoryType: "user_preference",
      source: "manual_user",
    },
  ]);
  await page.reload();
  await expect(page.getByText(memo, { exact: true })).toBeVisible();
  await page.screenshot({
    path: info.outputPath("mobile-memory-reloaded.png"),
    animations: "disabled",
  });
  await button(page, "新建记忆").tap();
  await field.fill(memo + "。");
  await create.tap();
  await expect(sheet.getByText("当前范围已有相同的记忆。")).toBeVisible();
  await field.fill("说明文字含 API key");
  await create.tap();
  await expect(
    sheet.getByText("记忆不能包含凭据，请移除敏感内容。"),
  ).toBeVisible();
  await sheet.getByRole("button", { name: "取消", exact: true }).tap();
  expect((await savedSnapshot(page)).manualMemories).toHaveLength(1);
  await page.goto("/mobile/projects");
  await button(page, "新建项目").tap();
  await page.getByRole("textbox", { name: "新项目名称" }).fill("记忆范围项目");
  await button(page, "创建项目").tap();
  await expect(page).toHaveURL(/\/mobile\/?$/);
  await page.goto("/mobile/settings?section=memory");
  await button(page, "新建记忆").tap();
  await sheet
    .getByRole("button", { name: "用户（跨项目）", exact: true })
    .tap();
  await sheet.getByRole("button", { name: "当前项目", exact: true }).tap();
  await sheet.getByRole("button", { name: "偏好", exact: true }).tap();
  await sheet.getByRole("button", { name: "习惯", exact: true }).tap();
  await field.fill(memo);
  await create.tap();
  await expect(sheet).toHaveCount(0);
  const snapshot = await savedSnapshot(page);
  expect(snapshot.manualMemories).toMatchObject([
    {
      scope: "project",
      projectId: snapshot.activeProjectId,
      memoryType: "user_habit",
    },
    { scope: "global", memoryType: "user_preference" },
  ]);
  await page.reload();
  await expect(
    page.getByText("习惯 · 手动添加", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("偏好 · 手动添加", { exact: true })).toHaveCount(
    0,
  );
  await button(page, "当前项目").tap();
  await button(page, "用户（跨项目）").tap();
  await expect(
    page.getByText("偏好 · 手动添加", { exact: true }),
  ).toBeVisible();
});

test("Pen 手机模板同一批卡片重排并保存成可编辑技能", async ({ page }, info) => {
  await page.goto("/mobile/extensions");
  await button(page, "技能").tap();
  await button(page, "浏览模板").tap();
  const cards = page.getByTestId("skill-template-card");
  await expect(cards).toHaveCount(4);
  const readOrder = () =>
    cards.evaluateAll((items) =>
      items.map((item) => item.getAttribute("aria-label")),
    );
  const order = await readOrder();
  for (const [width, columns] of [
    [1920, 2],
    [1440, 2],
    [1099, 3],
    [768, 2],
    [390, 1],
    [1920, 2],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() =>
        cards.evaluateAll((items) => {
          const top = items[0].getBoundingClientRect().top;
          return items.filter(
            (item) => item.getBoundingClientRect().top === top,
          ).length;
        }),
      )
      .toBe(columns);
    expect(await readOrder()).toEqual(order);
    await expect
      .poll(() =>
        cards
          .locator("img")
          .evaluateAll(
            (items) =>
              items.length === 4 &&
              items.every(
                (item) => (item as HTMLImageElement).naturalWidth > 0,
              ),
          ),
      )
      .toBe(true);
    await page.screenshot({
      path: info.outputPath(`mobile-templates-${width}.png`),
      animations: "disabled",
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await button(page, "使用模板 三维动画短片").tap();
  await expect(
    page.getByRole("textbox", { name: "名称（最多 200 字符）" }),
  ).toHaveValue("三维动画短片");
  await page
    .getByRole("textbox", { name: /^内容/ })
    .fill("把我的分镜切成三段。");
  await button(page, "保存条目").tap();
  await expect(page).toHaveURL(/\/mobile\/library\/?$/);
  await expect(
    page.getByText("把我的分镜切成三段。", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("把我的分镜切成三段。", { exact: true }),
  ).toBeVisible();
  expect((await savedSnapshot(page)).library).toMatchObject([
    {
      kind: "skill-instruction",
      name: "三维动画短片",
      content: "把我的分镜切成三段。",
    },
  ]);
});

test("Pen 手机画布任务三档保留筛选，批次明细保持真实输出状态", async ({
  page,
}, info) => {
  await page.goto("/mobile/");
  await expect(button(page, "打开菜单")).toBeVisible();
  const fixtures = [
    "succeeded",
    "failed",
    "unknown",
    "partial",
    "cancelled",
    "offline",
    "interrupted",
    "queued",
    "running",
  ] as const;
  const tasks = fixtures.map((status, index): CreationTask => ({
    id: `p-${status}`,
    idempotencyKey: `pen-mobile-${status}`,
    kind: "text",
    model: "离线验收",
    prompt: `验收 ${status}`,
    status,
    createdAt: index + 1,
    updatedAt: index + 1,
    attempt: 1,
    attachments: [],
    requestedOutputs: status === "partial" ? 2 : 1,
    completedOutputs: status === "succeeded" || status === "partial" ? 1 : 0,
    privacyMode: "byok_local",
    outputs:
      status === "partial"
        ? [
            {
              index: 0,
              status: "succeeded",
              text: "已归档的局部结果",
              model: "离线验收",
              createdAt: 1,
            },
            { index: 1, status: "unknown", model: "离线验收", createdAt: 1 },
          ]
        : [
            {
              index: 0,
              status:
                status === "queued" || status === "interrupted"
                  ? "waiting"
                  : status === "offline"
                    ? "unknown"
                    : status,
              model: "离线验收",
              createdAt: 1,
              ...(status === "succeeded" && { text: "完整保存的结果" }),
            },
          ],
  }));
  const snapshot: MobileSnapshot = {
    ...emptyMobileSnapshot(),
    revision: 10,
    activeProjectId: "pen-mobile-project",
    projects: [
      {
        id: "pen-mobile-project",
        name: "任务验收项目",
        revision: 1,
        createdAt: 1,
        updatedAt: 10,
        composerDraft: newMobileDraft(1),
        tasks,
        messages: [],
        assetIds: [],
        canvas: { nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } },
      },
    ],
  };
  await savedSnapshot(page, parseSnapshot(JSON.stringify(snapshot)));
  await page.goto("/mobile/canvas/pen-mobile-project");
  await button(page, "任务列表").tap();
  const sheet = page.getByRole("dialog");
  await expect(
    sheet.getByRole("button", { name: "展开批次列表" }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("mobile-task-summary.png"),
    animations: "disabled",
  });
  await sheet.getByRole("button", { name: "展开批次列表" }).tap();
  await sheet.getByRole("button", { name: "异常", exact: true }).tap();
  await sheet.getByRole("textbox", { name: "搜索任务" }).fill("partial");
  await expect(
    sheet.getByRole("button", { name: "验收 partial" }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("mobile-task-batch.png"),
    animations: "disabled",
  });
  await sheet.getByRole("button", { name: "打开任务工作台" }).tap();
  await expect(
    page.getByRole("textbox", { name: "搜索任务或模型" }),
  ).toHaveValue("partial");
  await expect(button(page, "异常")).toHaveAttribute("aria-pressed", "true");
  await button(page, "查看详情").tap();
  await expect(
    page.getByText("已归档的局部结果", { exact: true }),
  ).toBeVisible();
  await button(page, "输出 02 · 待核对").tap();
  await expect(
    page.getByText("所选输出 · 执行详情", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("请先核对原任务回执。待核对输出不能重复提交。"),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /安全重试/ })).toHaveCount(0);
  await page.screenshot({
    path: info.outputPath("mobile-workbench-unknown-output.png"),
    animations: "disabled",
    fullPage: true,
  });
  await button(page, "返回").tap();
  await expect(
    page.getByRole("textbox", { name: "搜索任务或模型" }),
  ).toHaveValue("partial");
  await expect(button(page, "异常")).toHaveAttribute("aria-pressed", "true");
  const persisted = (await savedSnapshot(page)).projects[0].tasks;
  expect(persisted.find(({ id }) => id === "p-running")?.status).toBe(
    "unknown",
  );
  expect(
    persisted.find(({ id }) => id === "p-running")?.outputs?.[0].status,
  ).toBe("unknown");
  expect(persisted.find(({ id }) => id === "p-queued")?.status).toBe(
    "interrupted",
  );
});
