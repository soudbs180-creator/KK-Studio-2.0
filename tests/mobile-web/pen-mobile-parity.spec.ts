import { expect, test, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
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

for (const [route, title, empty, emptyAction, destination] of [
  ["tasks", "任务", "还没有任务", "开始创作", /\/mobile\/?$/],
  ["history", "生成历史", "还没有生成记录", "查看任务", /\/mobile\/tasks$/],
] as const) {
  test(`Pen 手机${title}的搜索、筛选和空态一致`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(`/mobile/${route}`);
    await expect(page.getByText(empty, { exact: true })).toBeVisible();
    await expect(page.getByText(title, { exact: true })).toBeVisible();

    const search = page.getByPlaceholder("搜索任务或模型", { exact: true });
    const filter = button(page, "状态筛选");
    const allStatuses = button(page, "全部状态");
    const create = button(page, emptyAction);
    const searchBounds = await search.boundingBox();
    const filterBounds = await filter.boundingBox();
    const allBounds = await allStatuses.boundingBox();
    expect(searchBounds).toEqual({ x: 16, y: 164, width: 358, height: 48 });
    await expect(search).toHaveCSS("border-top-width", "1px");
    expect(allBounds).toEqual({ x: 16, y: 228, width: 88, height: 44 });
    expect(filterBounds).toEqual({ x: 112, y: 228, width: 44, height: 44 });
    expect(await create.boundingBox()).toEqual({
      x: 80,
      y: 401,
      width: 230,
      height: 44,
    });
    await page.screenshot({ path: info.outputPath(`${route}-light.png`) });

    await filter.tap();
    const options = page.getByRole("dialog");
    await expect(options.getByText("任务状态", { exact: true })).toBeVisible();
    await options.getByRole("button", { name: "异常", exact: true }).tap();
    await expect(options).toBeHidden();
    await expect(button(page, "异常")).toHaveAttribute("aria-pressed", "true");
    await search.fill("无匹配内容");
    await expect(page.getByText("没有匹配记录", { exact: true })).toBeVisible();
    await search.clear();
    await button(page, "异常").tap();
    await options.getByRole("button", { name: "全部状态", exact: true }).tap();
    await expect(options).toBeHidden();
    await expect(page.getByText(empty, { exact: true })).toBeVisible();
    await create.tap();
    await expect(page).toHaveURL(destination);
  });
}

test("Pen 手机首页和新创作的输入框与导航固定在同一位置", async ({
  page,
}, info) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/mobile/");
  await expect(
    page.getByText("今天，想创造什么？", { exact: true }),
  ).toBeVisible();
  const composer = page.getByTestId("phone-compact-composer");
  const nav = page.getByTestId("phone-navigation");
  const create = button(page, "新创作");
  expect(await composer.boundingBox()).toEqual({
    x: 16,
    y: 572,
    width: 358,
    height: 152,
  });
  expect(await nav.boundingBox()).toEqual({
    x: 16,
    y: 744,
    width: 282,
    height: 64,
  });
  expect(await create.boundingBox()).toEqual({
    x: 310,
    y: 744,
    width: 64,
    height: 64,
  });
  await expect(composer).toHaveCSS("background-color", "rgb(244, 245, 247)");
  await expect(composer).toHaveCSS("border-color", "rgb(220, 223, 228)");
  await expect(nav.getByRole("tab", { selected: true })).toHaveAccessibleName(
    "创作",
  );
  await expect(nav.getByRole("tab")).toHaveCount(4);
  await expect(button(page, "发送")).toBeDisabled();
  await page.screenshot({ path: info.outputPath("PVSH3-home.png") });

  await button(page, "开始输入创作内容").tap();
  const input = page.getByRole("textbox", { name: "创作输入", exact: true });
  await expect(input).toBeFocused();
  expect(await composer.boundingBox()).toEqual({
    x: 16,
    y: 572,
    width: 358,
    height: 152,
  });
  expect(await nav.boundingBox()).toEqual({
    x: 16,
    y: 744,
    width: 358,
    height: 64,
  });
  await expect(create).toHaveCount(0);
  await button(page, "参数选项").tap();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "自动", exact: true })
    .tap();
  await button(page, "关闭面板").tap();
  await expect(button(page, "参数选项")).toHaveText("自动");
  await page.screenshot({ path: info.outputPath("U2TkpG-new-creation.png") });
  await input.fill("验证固定输入保留真实草稿");
  await page.reload();
  await expect(input).toHaveValue("验证固定输入保留真实草稿");
  await expect(button(page, "参数选项")).toHaveText("自动");
});

test("Pen 项目与素材的手机页面入口共用保留数据", async ({ page }, info) => {
  const projectName = "逐页核验项目";
  const imageName = "inspiration-city.png";
  const screenshot = (name: string) =>
    page.screenshot({ path: info.outputPath(name), animations: "disabled" });
  let projectUrl: string;

  await test.step("PVSH3 手机首页到项目库", async () => {
    await page.goto("/mobile/");
    await expect(
      page.getByText("今天，想创造什么？", { exact: true }),
    ).toBeVisible();
    await expect(button(page, "开始输入创作内容")).toBeVisible();
    await screenshot("01-mobile-home.png");
    await page.getByRole("tab", { name: "项目", exact: true }).tap();
    await expect(page).toHaveURL(/\/mobile\/projects$/);
  });
  await test.step("Jy3B7 项目新建、筛选、菜单与详情入口", async () => {
    await expect(page.getByText("你的项目", { exact: true })).toBeVisible();
    await button(page, "新建项目").tap();
    await page.getByRole("textbox", { name: "新项目名称" }).fill(projectName);
    await button(page, "创建项目").tap();
    await expect(page).toHaveURL(/\/mobile\/?$/);
    await page.getByRole("tab", { name: "项目", exact: true }).tap();
    const card = button(page, `项目管理：${projectName}`);
    const cover = await card.boundingBox();
    expect(cover?.width).toBeCloseTo(171, 0);
    expect(cover?.height).toBeGreaterThanOrEqual(231);
    await button(page, "最近更新").tap();
    await expect(button(page, "最早更新")).toBeVisible();
    await button(page, "筛选项目").tap();
    await page
      .getByRole("textbox", { name: "搜索项目", exact: true })
      .fill("没有这个项目");
    await button(page, "完成").tap();
    await expect(card).toHaveCount(0);
    await button(page, "全部").tap();
    await expect(card).toBeVisible();
    await screenshot("02-mobile-projects.png");
    await button(page, `更多项目操作：${projectName}`).tap();
    await button(page, "重命名").tap();
    await expect(
      page.getByRole("textbox", { name: "项目名称", exact: true }),
    ).toHaveValue(projectName);
    await button(page, "保存名称").tap();
    await card.tap();
    projectUrl = page.url();
  });
  await test.step("F0dHRm 项目详情分组、消息、提案与项目包", async () => {
    await expect(page.getByText("项目详情", { exact: true })).toBeVisible();
    expect((await button(page, "打开创作").boundingBox())?.height).toBeCloseTo(
      64,
      0,
    );
    await screenshot("03-mobile-project-detail.png");
    await button(page, "项目分组").tap();
    await page
      .getByRole("textbox", { name: "分组名称（留空取消分组）" })
      .fill("逐页核验");
    await button(page, "保存分组").tap();
    await expect(page.getByText(/逐页核验 · 0 个任务/)).toBeVisible();
    await button(page, "消息记录与导出").tap();
    await expect(page).toHaveURL(/\/mobile\/messages$/);
    await page.goto(projectUrl);
    await button(page, "提案、预览与批准").tap();
    await expect(page.getByText("还没有提案", { exact: true })).toBeVisible();
    await page.goto(projectUrl);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      button(page, "导出项目包与原件").tap(),
    ]);
    const packagePath = await download.path();
    const [backupPicker] = await Promise.all([
      page.waitForEvent("filechooser"),
      button(page, "项目备份与恢复").tap(),
    ]);
    await backupPicker.setFiles({
      name: download.suggestedFilename(),
      mimeType: "application/json",
      buffer: await readFile(packagePath),
    });
    await expect(
      page.getByRole("dialog").getByText(/逐页核验项目/),
    ).toBeVisible();
    const restore = button(page, "确认创建独立恢复项目");
    await restore.tap();
    await expect(page).toHaveURL(/\/mobile\/projects$/);
    await page.goto(projectUrl);
    await button(page, "创建独立副本").tap();
    await button(page, "确认创建副本").tap();
    await expect(page).toHaveURL(/\/mobile\/projects$/);
    await page.goto(projectUrl);
    await button(page, "打开创作").tap();
    await expect(page.getByText(projectName, { exact: true })).toBeVisible();
  });
  await test.step("ND884 资产导入、详情、收藏与刷新", async () => {
    await page.getByRole("tab", { name: "资产", exact: true }).tap();
    await expect(page.getByText("还没有资产", { exact: true })).toBeVisible();
    await screenshot("04-mobile-assets.png");
    await button(page, "生成历史").tap();
    await expect(page).toHaveURL(/\/mobile\/history$/);
    await page.goto("/mobile/materials");
    await button(page, "导入资产").tap();
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      button(page, "导入图片").tap(),
    ]);
    await chooser.setFiles(
      fileURLToPath(
        new URL("../../public/design/pen/" + imageName, import.meta.url),
      ),
    );
    await expect(page.getByText(imageName, { exact: true })).toBeVisible();
    await button(page, "收藏").tap();
    await button(page, "喜欢").tap();
    await button(page, "筛选与管理").tap();
    await expect(page.getByRole("textbox", { name: "搜索素材" })).toBeVisible();
    await button(page, "完成").tap();
    await button(page, "查看素材").tap();
    await expect(page).toHaveURL(/\/mobile\/materials\/.+/);
    await page.reload();
    await expect(
      page.getByText(imageName, { exact: true }).first(),
    ).toBeVisible();
    await page.goto("/mobile/materials");
  });
  await test.step("pkqQ5 创作库空态、资料管理、条目与预览", async () => {
    await button(page, "创作库").tap();
    await expect(
      page.getByText("还没有创作条目", { exact: true }),
    ).toBeVisible();
    await screenshot("05-mobile-library.png");
    await button(page, "资料管理").tap();
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("button", { name: "导入库文件" }),
    ).toBeVisible();
    await button(page, "完成").tap();
    await button(page, "新建条目").tap();
    await page
      .getByRole("textbox", { name: "名称（最多 200 字符）" })
      .fill("逐页核验条目");
    await page
      .getByRole("textbox", { name: /^内容（/ })
      .fill("测试项目三段分镜");
    await button(page, "保存条目").tap();
    await page.goto("/mobile/library");
    await button(page, "预览与使用").tap();
    await expect(
      page
        .getByText("测试项目三段分镜", { exact: true })
        .filter({ visible: true }),
    ).toBeVisible();
    await page.goto("/mobile/library");
    await button(page, "模板").tap();
    await expect(page.getByText("没有匹配条目", { exact: true })).toBeVisible();
    await button(page, "全部").tap();
    await button(page, "资料管理").tap();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      button(page, "导出整个库").tap(),
    ]);
    const [picker] = await Promise.all([
      page.waitForEvent("filechooser"),
      button(page, "导入库文件").tap(),
    ]);
    await picker.setFiles({
      name: download.suggestedFilename(),
      mimeType: "application/json",
      buffer: await readFile(await download.path()),
    });
    await expect(dialog.getByText(/预检通过：1/)).toBeVisible();
    await button(page, "确认导入独立条目").tap();
    await expect(dialog).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("逐页核验条目", { exact: true })).toHaveCount(
      2,
    );
  });
  await test.step("hj2Qz 搜索空态、范围、结果与项目返回", async () => {
    await page.goto("/mobile/materials");
    await button(page, "搜索").tap();
    await expect(page.getByText("搜索你的内容", { exact: true })).toBeVisible();
    const field = page.getByRole("textbox", { name: "搜索当前账号的设备内容" });
    expect((await field.boundingBox())?.width).toBeCloseTo(358, 0);
    await screenshot("06-mobile-search.png");
    await field.fill("不存在的资产");
    await expect(page.getByText("没有匹配内容")).toBeVisible();
    await field.fill(imageName);
    await button(page, "素材").tap();
    await button(page, imageName).tap();
    await expect(page).toHaveURL(/\/mobile\/materials\/.+/);
    await button(page, "返回").tap();
    await expect(field).toHaveValue(imageName);
    await button(page, "全部").tap();
    await field.fill("逐页核验条目");
    await expect(button(page, "逐页核验条目")).toHaveCount(2);
    await field.fill(projectName);
    await button(page, "项目").tap();
    await button(page, projectName).tap();
    await expect(page).toHaveURL(/\/mobile\/?$/);
    await expect(field).toBeHidden();
    await expect(
      page.getByText(projectName, { exact: true }).filter({ visible: true }),
    ).toBeVisible();
    const saved = await savedSnapshot(page);
    expect(
      saved.projects.find((p) => p.id === saved.activeProjectId)?.name,
    ).toBe(projectName);
  });
});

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

test("手机画布链接恢复项目，任务筛选和批次明细保留真实输出状态", async ({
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
  await expect(page).toHaveURL(/\/mobile\/?$/);
  await expect(page.getByText("任务验收项目", { exact: true })).toBeVisible();
  await button(page, "打开菜单").tap();
  await button(page, "任务").tap();
  await expect(page).toHaveURL(/\/mobile\/tasks$/);
  await page.screenshot({
    path: info.outputPath("mobile-task-summary.png"),
    animations: "disabled",
  });
  await button(page, "状态筛选").tap();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "异常", exact: true }).tap();
  await page.getByRole("textbox", { name: "搜索任务或模型" }).fill("partial");
  await expect(
    page.getByText("离线验收 · 1/2 已保存", { exact: true }),
  ).toBeVisible();
  await expect(button(page, "查看详情")).toHaveCount(1);
  await page.screenshot({
    path: info.outputPath("mobile-task-batch.png"),
    animations: "disabled",
  });
  await expect(
    page.getByRole("textbox", { name: "搜索任务或模型" }),
  ).toHaveValue("partial");
  await expect(button(page, "异常")).toHaveAttribute("aria-pressed", "true");
  await button(page, "查看详情").tap();
  await expect(
    page
      .getByText("已归档的局部结果", { exact: true })
      .filter({ visible: true }),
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
