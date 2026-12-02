import { addNodeChoice } from "../support/addNodeChoice.mjs";
import { expect, test, type Page } from "@playwright/test";
import {
  openOfficialApi,
  expandProviderAdvanced,
  selectHomeApiModel,
} from "./helpers";
import fs from "node:fs/promises";
import { isEnabled } from "../../src/app/featureFlags";
import {
  CREATION_STORAGE_KEY,
  createProject,
  createTask,
  emptySnapshot,
  projectChatView,
  serializeCreationSnapshot,
} from "../../src/features/creation/model";

const endpoint = "https://models.example.test/v1/images/generations";
const pixel =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

async function configure(page: Page, outputCount = 4, model = "image-test") {
  const snapshot = emptySnapshot();
  snapshot.revision = Date.now();
  snapshot.homeDraft.outputCount = outputCount;
  // Batch semantics belong to the initial task draft, not the model popup.
  await page.addInitScript(
    ({ key, initial }) => {
      const current = JSON.parse(localStorage.getItem(key) ?? "null");
      if (!current || current.revision < initial.revision)
        localStorage.setItem(key, JSON.stringify(initial));
    },
    { key: CREATION_STORAGE_KEY, initial: snapshot },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "模型", exact: true }).click();
  await page
    .getByRole("menu")
    .getByRole("button", { name: "模型接入…", exact: true })
    .click();
  await openOfficialApi(page);
  await expandProviderAdvanced(page);
  await page.getByLabel("接口地址").fill("https://models.example.test/v1");
  await page.getByLabel("API Key", { exact: true }).fill("fixture-key");
  await page.getByLabel("模型名称").fill(model);
  await page.getByRole("button", { name: "保存连接", exact: true }).click();
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await selectHomeApiModel(page);
}
async function submit(page: Page) {
  await page.getByLabel("创作提示词").fill("带有磨砂材质的白色风扇");
  await page.getByRole("button", { name: "开始创建项目" }).click();
}
async function workbench(page: Page) {
  await page.getByRole("button", { name: "打开任务列表" }).click();
  await page.getByRole("button", { name: "打开任务工作台" }).click();
}

async function openFullWorkspaceAssets(page: Page) {
  await page.getByRole("button", { name: "资源管理", exact: true }).click();
  await page
    .getByTestId("asset-panel")
    .getByRole("button", { name: "打开完整资产管理", exact: true })
    .click();
}

const connectionsKey = "kk-studio-next:provider-connections:v1";
async function configureBatch(page: Page, concurrencyLimit: number) {
  await configure(page, 5, "dall-e-3");
  await page.evaluate(
    ({ key, concurrencyLimit }) => {
      const connections = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (connections.length !== 1)
        throw new Error("Expected one fixture connection");
      connections[0].concurrencyLimit = concurrencyLimit;
      localStorage.setItem(key, JSON.stringify(connections));
    },
    { key: connectionsKey, concurrencyLimit },
  );
}

async function openBatch(page: Page) {
  await workbench(page);
  await page.getByRole("tab", { name: "Generate" }).click();
  return page.getByRole("group", { name: "批次输出进度" });
}

for (const limit of [1, 2, 3, 4]) {
  test(`批次连接并发 ${limit} 的真实派发和槽位回写`, async ({ page }) => {
    const calls: string[] = [];
    const release = Promise.withResolvers<void>();
    await page.route(endpoint, async (route) => {
      calls.push(route.request().headers()["idempotency-key"]);
      await release.promise;
      await route.fulfill({ json: { data: [{ b64_json: pixel }] } });
    });
    try {
      await configureBatch(page, limit);
      await submit(page);
      await page.getByRole("button", { name: "批准并提交" }).click();
      const progress = await openBatch(page);
      await expect(
        progress.getByText(`运行 ${limit}`, { exact: true }),
      ).toBeVisible();
      await expect(
        progress.getByText(`排队 ${5 - limit}`, { exact: true }),
      ).toBeVisible();
      await expect.poll(() => calls.length).toBe(limit);
      await expect
        .poll(() =>
          page.evaluate(
            (key) =>
              JSON.parse(localStorage.getItem(key) ?? "[]")[0]?.activeJobs,
            connectionsKey,
          ),
        )
        .toBe(limit);
      release.resolve();
      await expect(progress).toContainText("完成 5 / 5 个输出");
      expect(calls).toHaveLength(5);
      expect(new Set(calls).size).toBe(5);
    } finally {
      release.resolve();
    }
  });
}

test("批次 429 等待连接冷却，按原幂等键恢复且只重发已拒绝请求", async ({
  page,
}, info) => {
  const calls: { key: string; at: number }[] = [];
  const first = Promise.withResolvers<void>();
  const second = Promise.withResolvers<void>();
  await page.route(endpoint, async (route) => {
    const requestKey = route.request().headers()["idempotency-key"];
    calls.push({ key: requestKey, at: Date.now() });
    if (calls.length === 1) {
      await first.promise;
      await route.fulfill({
        status: 429,
        headers: {
          "Retry-After": "1",
          "Access-Control-Expose-Headers": "Retry-After",
        },
        json: { error: { message: "fixture" } },
      });
      return;
    }
    if (calls.length === 2) await second.promise;
    await route.fulfill({ json: { data: [{ b64_json: pixel }] } });
  });
  try {
    await configureBatch(page, 2);
    await submit(page);
    await page.getByRole("button", { name: "批准并提交" }).click();
    const progress = await openBatch(page);
    await expect.poll(() => calls.length).toBe(2);
    first.resolve();
    await expect(page.locator("[data-pencil-node=gnVEc]")).toContainText(
      "连接冷却中",
    );
    const deadline = await page.evaluate(
      (key) =>
        JSON.parse(localStorage.getItem(key) ?? "[]")[0]
          .cooldownUntil as number,
      connectionsKey,
    );
    second.resolve();
    await expect(progress).toContainText("完成 1 / 5 个输出");
    expect(calls).toHaveLength(2);
    await page.screenshot({ path: info.outputPath("batch-429-cooldown.png") });
    await expect(progress).toContainText("完成 5 / 5 个输出", {
      timeout: 12_000,
    });
    expect(calls).toHaveLength(6);
    expect(calls.filter(({ key }) => key === calls[0].key)).toHaveLength(2);
    expect(new Set(calls.map(({ key }) => key)).size).toBe(5);
    expect(calls.slice(2).every(({ at }) => at >= deadline)).toBe(true);
  } finally {
    first.resolve();
    second.resolve();
  }
});

for (const [mode, title] of [
  ["abort", "原请求断开后停止批次派发并锁定原任务重试"],
  ["cancel", "取消保留已归档输出并区分待核对和未发取消"],
  ["unusable", "受理不明的成功回执停止派发并保留原请求键"],
] as const) {
  test(title, async ({ page }, info) => {
    let requests = 0;
    let originalKey: string | undefined;
    const cancel = mode === "cancel";
    const release = Promise.withResolvers<void>();
    await page.route(endpoint, async (route) => {
      if (++requests === 1) {
        await route.fulfill({ json: { data: [{ b64_json: pixel }] } });
        return;
      }
      originalKey = route.request().headers()["idempotency-key"];
      await release.promise;
      if (mode === "unusable") await route.fulfill({ json: { data: [] } });
      else await route.abort();
    });
    try {
      await configureBatch(page, 1);
      await submit(page);
      await page.getByRole("button", { name: "批准并提交" }).click();
      const progress = await openBatch(page);
      await expect(progress).toContainText("完成 1 / 5 个输出");
      await expect.poll(() => requests).toBe(2);
      if (cancel)
        await page
          .getByTestId("task-workbench")
          .getByRole("button", { name: "取消", exact: true })
          .click();
      else release.resolve();
      await expect(
        progress.getByText("待核对 1", { exact: true }),
      ).toBeVisible();
      await expect(
        progress.getByText(cancel ? "取消 3" : "失败 3", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "单项重试", exact: true }),
      ).toHaveCount(0);
      await expect
        .poll(() =>
          page.evaluate(
            (key) =>
              JSON.parse(localStorage.getItem(key) ?? "[]")[0]?.activeJobs,
            connectionsKey,
          ),
        )
        .toBe(0);
      expect(requests).toBe(2);
      expect(originalKey).toBeTruthy();
      await expect(page.locator(".batch-cell.is-unknown")).toContainText(
        originalKey!,
      );
      if (mode === "unusable") {
        await page.reload();
        await page.getByRole("button", { name: "项目库", exact: true }).click();
        await page.locator(".project-library-card").click();
        const restored = await openBatch(page);
        await expect(
          restored.getByText("待核对 1", { exact: true }),
        ).toBeVisible();
        await expect(page.locator(".batch-cell.is-unknown")).toContainText(
          originalKey!,
        );
        expect(requests).toBe(2);
      }
      await page.screenshot({
        path: info.outputPath(
          cancel ? "batch-cancelled.png" : "batch-unknown.png",
        ),
      });
    } finally {
      release.resolve();
    }
  });
}

for (const [status, submissionState, reason] of [
  ["failed", "unknown", /受理状态不明/],
  ["partial", "submitted", /已提交/],
  ["interrupted", "unknown", /受理状态不明/],
] as const) {
  test(`重试动作遵循受理边界 ${status} ${submissionState}`, async ({
    page,
  }, info) => {
    let requests = 0;
    await page.route(endpoint, async (route) => {
      requests += 1;
      await route.fulfill({ status: 500, body: "unexpected retry" });
    });
    const project = createProject({
      prompt: "恢复的费用边界夹具",
      model: "image-test",
      kind: "image",
      attachments: [],
    });
    project.name = "恢复的重试边界";
    const task = createTask(project);
    task.status = status;
    task.submissionState = submissionState;
    task.outputs = task.outputs.map((output) => ({
      ...output,
      status: "failed",
    }));
    project.tasks = [task];
    await page.goto("/");
    await page.evaluate(
      ({ key, value }) => localStorage.setItem(key, JSON.stringify(value)),
      {
        key: CREATION_STORAGE_KEY,
        value: serializeCreationSnapshot({
          ...emptySnapshot(),
          version: 3,
          revision: Date.now(),
          activeProjectId: project.id,
          projects: [projectChatView(project)],
        }),
      },
    );
    await page.reload();
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page
      .locator(".project-library-card")
      .filter({ hasText: project.name })
      .click();
    const hudRetry = page
      .locator(".project-task-status")
      .getByRole("button", { name: "重试", exact: true });
    await expect(hudRetry).toBeDisabled();
    await expect(hudRetry).toHaveAttribute("title", reason);
    await hudRetry.evaluate((element: HTMLButtonElement) => element.click());
    await page.getByRole("button", { name: "打开任务列表" }).click();
    await page
      .getByRole("button", { name: `查看任务 ${task.id}`, exact: true })
      .click();
    const detail = page.getByRole("dialog", { name: "任务详情", exact: true });
    const detailRetry = detail.getByRole("button", {
      name: "重试任务",
      exact: true,
    });
    await expect(detailRetry).toBeDisabled();
    await expect(detailRetry).toHaveAttribute("title", reason);
    await expect(detail).toContainText(reason);
    await detailRetry.evaluate((element: HTMLButtonElement) => element.click());
    await detail
      .getByRole("button", { name: "关闭任务详情", exact: true })
      .click();
    await page.getByRole("button", { name: "打开任务工作台" }).click();
    const retry = page
      .getByTestId("task-workbench")
      .getByRole("button", { name: "重试剩余", exact: true });
    await expect(retry).toBeDisabled();
    await expect(retry).toHaveAttribute("title", reason);
    await expect(page.getByTestId("task-workbench")).toContainText(reason);
    await retry.evaluate((element: HTMLButtonElement) => element.click());
    await expect(page.locator(".task-queue-item")).toHaveCount(1);
    expect(requests).toBe(0);
    await page.screenshot({
      path: info.outputPath(`retry-${status}-${submissionState}.png`),
      animations: "disabled",
    });
  });
}

test("重试动作遵循活动子任务的输出保护", async ({ page }, info) => {
  let requests = 0;
  let release: (() => void) | undefined;
  await page.route(endpoint, async (route) => {
    requests += 1;
    if (requests === 2)
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    await route
      .fulfill({
        status: 400,
        json: { error: { message: "fixture: rejected before acceptance" } },
      })
      .catch(() => undefined);
  });
  try {
    await configure(page, 1);
    await submit(page);
    await page.getByRole("button", { name: "批准并提交" }).click();
    await expect(page.locator(".project-task-failed")).toBeVisible();
    await workbench(page);
    const panel = page.getByTestId("task-workbench");
    const retry = panel.getByRole("button", {
      name: "重试剩余",
      exact: true,
    });
    await expect(retry).toBeEnabled();
    await retry.click();
    await page.getByRole("button", { name: "批准并提交" }).click();
    await expect.poll(() => requests).toBe(2);
    await expect(panel.locator(".task-queue-item")).toHaveCount(2);
    await expect(retry).toBeDisabled();
    await expect(retry).toHaveAttribute(
      "title",
      /重试任务.*进行|重试任务.*核对/,
    );
    await expect(panel).toContainText(/重试任务.*进行|重试任务.*核对/);
    await retry.evaluate((element: HTMLButtonElement) => element.click());
    await expect(panel.locator(".task-queue-item")).toHaveCount(2);
    expect(requests).toBe(2);
    await page.getByRole("tab", { name: "Generate", exact: true }).click();
    const singleRetry = panel.getByRole("button", {
      name: "单项重试",
      exact: true,
    });
    await expect(singleRetry).toBeDisabled();
    await expect(singleRetry).toHaveAttribute("title", /已有重试任务/);
    await singleRetry.evaluate((element: HTMLButtonElement) => element.click());
    const parentId = await page.evaluate((key) => {
      const snapshot = JSON.parse(localStorage.getItem(key)!);
      return snapshot.projects.find(
        (project: { id: string }) => project.id === snapshot.activeProjectId,
      ).tasks[0].id as string;
    }, CREATION_STORAGE_KEY);
    await panel
      .getByRole("button", { name: "关闭任务工作台", exact: true })
      .click();
    await page.getByRole("button", { name: "打开任务列表" }).click();
    // The running child is outside this filter; the detail still needs all tasks.
    const popover = page.getByRole("region", { name: "任务列表", exact: true });
    await popover.getByRole("button", { name: "异常", exact: true }).click();
    await expect(popover.locator(".task-card")).toHaveCount(1);
    await popover
      .getByRole("button", { name: `查看任务 ${parentId}`, exact: true })
      .click();
    const detail = page.getByRole("dialog", { name: "任务详情", exact: true });
    const detailRetry = detail.getByRole("button", {
      name: "重试任务",
      exact: true,
    });
    await expect(detailRetry).toBeDisabled();
    await expect(detailRetry).toHaveAttribute("title", /已有重试任务/);
    await detailRetry.evaluate((element: HTMLButtonElement) => element.click());
    expect(requests).toBe(2);
    await page.screenshot({
      path: info.outputPath("retry-child-fenced.png"),
      animations: "disabled",
    });
  } finally {
    release?.();
  }
});

async function injectPlanReview(page: Page) {
  await page.waitForFunction(() => {
    const raw = localStorage.getItem("kk-studio-next:creation:v1");
    try {
      return Boolean(raw && JSON.parse(raw).projects?.length);
    } catch {
      return false;
    }
  });
  await page.evaluate(async () => {
    type SnapshotProject = { id: string; [key: string]: unknown };
    type Snapshot = {
      activeProjectId?: string;
      revision: number;
      projects: SnapshotProject[];
    };
    const indexedSnapshot = await new Promise<Snapshot | null>(
      (resolve, reject) => {
        const request = indexedDB.open("kk-studio-next", 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const read = db
            .transaction("creation", "readonly")
            .objectStore("creation")
            .get("snapshot");
          read.onerror = () => reject(read.error);
          read.onsuccess = () => {
            db.close();
            resolve(read.result ?? null);
          };
        };
      },
    );
    const localSnapshot = JSON.parse(
      localStorage.getItem("kk-studio-next:creation:v1") ?? "null",
    ) as Snapshot | null;
    const snapshot = indexedSnapshot ?? localSnapshot;
    if (!snapshot) throw new Error("creation snapshot missing");
    const project = snapshot.projects.find(
      (entry: { id: string }) => entry.id === snapshot.activeProjectId,
    );
    if (!project) throw new Error("active project missing");
    const now = Date.now();
    project.stagePlans = [
      {
        id: "plan-browser",
        title: "季度宣传计划",
        projectId: project.id,
        createdBy: "agent",
        revision: 0,
        stages: [
          {
            index: 0,
            name: "草案",
            goal: "等待用户确认",
            status: "plan_review",
            approvalGate: "plan",
            workItems: [
              {
                id: "work-browser",
                kind: "image",
                prompt: "产品主视觉",
                dependencies: [],
                status: "queued",
                createdAt: now,
                updatedAt: now,
              },
            ],
            createdAt: now,
            updatedAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
    ];
    snapshot.revision += 1;
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("kk-studio-next", 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction("creation", "readwrite");
        transaction.objectStore("creation").put(snapshot, "snapshot");
        transaction.oncomplete = () => {
          db.close();
          resolve();
        };
        transaction.onerror = () => reject(transaction.error);
      };
    });
  });
}

test(
  "阶段计划在任务工作台显示，未配置模型时批准前保留计划且不派发",
  { tag: "@task-workbench-flags" },
  async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page.getByRole("button", { name: "新建项目", exact: true }).click();
    await injectPlanReview(page);
    await page.reload();
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page.locator(".project-library-card").first().click();
    await workbench(page);
    await expect(
      page.getByRole("tab", { name: "Plan", exact: true }),
    ).toHaveCount(1);
    await expect(page.getByRole("tab", { name: /^阶段计划/ })).toHaveCount(0);
    await page.getByRole("tab", { name: "Plan", exact: true }).click();
    await expect(page.getByTestId("stage-plan-panel")).toHaveCount(1);
    await expect(page.getByTestId("stage-plan-panel")).toContainText(
      "季度宣传计划",
    );
    await expect(page.getByTestId("stage-plan-panel")).toContainText(
      "计划审批",
    );
    await page.getByRole("button", { name: "核对并执行", exact: true }).click();
    await expect(
      page.getByTestId("stage-plan-panel").getByRole("alert"),
    ).toContainText("指定已配置的真实模型");
    await expect(page.getByTestId("stage-plan-panel")).toContainText(
      "等待计划审批",
    );
    expect(
      await page.evaluate(() => {
        const snapshot = JSON.parse(
          localStorage.getItem("kk-studio-next:creation:v1")!,
        );
        return snapshot.projects.find(
          (p: { id: string }) => p.id === snapshot.activeProjectId,
        ).tasks.length;
      }),
    ).toBe(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator(".task-workbench-tabs")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  },
);

test(
  "审批阻断远程请求，部分成功矩阵单项重试回填且审阅任务保留",
  { tag: "@task-workbench-flags" },
  async ({ page }) => {
    let requests = 0;
    const preview = (
      await fs.readFile("public/fixtures/demo/blue-hour.png")
    ).toString("base64");
    await page.route(endpoint, async (route) => {
      requests += 1;
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          data:
            requests === 1
              ? [{ b64_json: pixel }, { b64_json: preview }]
              : [{ b64_json: preview }],
        }),
      });
    });
    await configure(page);
    await submit(page);
    await expect(
      page.getByRole("dialog", { name: "人工审批任务" }),
    ).toBeVisible();
    expect(requests).toBe(0);
    await expect(
      page.getByRole("dialog", { name: "人工审批任务" }),
    ).toContainText("数据保留");
    await expect(
      page.getByRole("dialog", { name: "人工审批任务" }),
    ).toContainText("尚未取得报价");
    await page.getByRole("button", { name: "批准并提交" }).click();
    await expect(page.locator(".project-task-partial")).toBeVisible();
    await workbench(page);
    await page.getByRole("tab", { name: "Generate" }).click();
    await expect(page.locator(".batch-cell")).toHaveCount(4);
    const outputDetails = page.getByRole("region", {
      name: "所选输出 · 执行详情",
    });
    for (const [slot, previewName] of [
      ["输出 01", "输出 1"],
      ["输出 02", "输出 2"],
    ]) {
      await page.getByRole("button", { name: slot, exact: true }).click();
      const outputPreview = outputDetails.getByRole("img", {
        name: previewName,
        exact: true,
      });
      await expect(outputPreview).toBeVisible();
      await expect
        .poll(() =>
          outputPreview.evaluate(
            (image: HTMLImageElement) => image.naturalWidth,
          ),
        )
        .toBeGreaterThan(0);
    }
    await expect(page.locator(".batch-matrix-header")).toContainText(
      "单项可重试",
    );
    const progress = page.getByRole("group", { name: "批次输出进度" });
    await expect(progress).toContainText("完成 2 / 4 个输出");
    await expect(progress.getByText("失败 2", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "单项重试" }).first().click();
    expect(requests).toBe(1);
    await page.getByRole("button", { name: "批准并提交" }).click();
    const originalTask = page.getByRole("button", {
      name: "image-test 部分完成 3/4",
      exact: true,
    });
    await originalTask.click();
    await expect(page.locator(".batch-cell.is-succeeded")).toHaveCount(3);
    await expect(progress).toContainText("完成 3 / 4 个输出");
    await expect(progress.getByText("失败 1", { exact: true })).toBeVisible();
    expect(requests).toBe(2);
    await expect(page.locator(".task-queue-item")).toHaveCount(2);
    await page.getByRole("tab", { name: "Export" }).click();
    const region = page.getByLabel("评论区域标记");
    await expect(region).toBeVisible();
    const box = (await region.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6);
    await page.mouse.up();
    await page.getByLabel("评论", { exact: true }).fill("降低这一区域的高光");
    await page.getByRole("button", { name: "添加评论", exact: true }).click();
    await page.getByRole("button", { name: "评论转任务", exact: true }).click();
    await page.getByLabel("评论任务分配").selectOption("reviewer");
    await page.getByRole("button", { name: "关闭任务工作台" }).click();
    await workbench(page);
    await originalTask.click();
    await page.getByRole("tab", { name: "Export" }).click();
    await expect(page.locator(".comment-entry")).toContainText(
      "降低这一区域的高光",
    );
    await expect(page.getByLabel("评论任务分配")).toHaveValue("reviewer");
  },
);

test("归档不明与失败输出并存时，矩阵不提供普通重试", async ({
  page,
}, testInfo) => {
  let requests = 0;
  await page.route(endpoint, async (route) => {
    requests += 1;
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        data: [{ b64_json: pixel }, { b64_json: "invalid!!" }],
      }),
    });
  });
  await configure(page);
  await submit(page);
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect(page.locator(".project-task-unknown")).toBeVisible();
  await workbench(page);
  await page.getByRole("tab", { name: "Generate" }).click();
  await expect(page.locator(".batch-cell.is-succeeded")).toHaveCount(1);
  await expect(page.locator(".batch-cell.is-unknown")).toHaveCount(1);
  await expect(page.locator(".batch-cell.is-failed")).toHaveCount(2);
  const progress = page.getByRole("group", { name: "批次输出进度" });
  await expect(progress).toContainText("完成 1 / 4 个输出");
  await expect(progress.getByText("待核对 1", { exact: true })).toBeVisible();
  await expect(progress.getByText("失败 2", { exact: true })).toBeVisible();
  await expect(page.locator(".batch-cell.is-failed").first()).not.toContainText(
    "可单项重试",
  );
  await expect(page.locator(".batch-matrix-header")).not.toContainText(
    "单项可重试",
  );
  await expect(
    page.getByRole("button", { name: "单项重试", exact: true }),
  ).toHaveCount(0);
  expect(requests).toBe(1);
  await expect(page.locator(".app")).toHaveAttribute(
    "data-runtime-mode",
    "production",
  );
  await page.screenshot({
    path: testInfo.outputPath("unknown-failed-matrix.png"),
  });
  await testInfo.attach("production-runtime", {
    body: JSON.stringify(
      await page.evaluate(() => ({
        url: location.href,
        mode: document.querySelector(".app")?.getAttribute("data-runtime-mode"),
        entry: document
          .querySelector(".app")
          ?.getAttribute("data-runtime-entry"),
        scripts: [...document.scripts]
          .map((script) => script.src)
          .filter(Boolean),
      })),
    ),
    contentType: "application/json",
  });
});

test("提交后暂停进入受理状态不明并保留已归档结果", async ({ page }) => {
  let finish: (() => void) | undefined;
  await page.route(endpoint, async (route) => {
    await new Promise<void>((resolve) => {
      finish = resolve;
    });
    await route
      .fulfill({
        contentType: "application/json",
        body: JSON.stringify({ data: [{ b64_json: pixel }] }),
      })
      .catch(() => {});
  });
  await configure(page, 1);
  await submit(page);
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect(page.locator(".project-task-running")).toBeVisible();
  await workbench(page);
  for (const action of ["暂停", "取消"]) {
    const button = page
      .locator(".task-workbench-actions")
      .getByRole("button", { name: action, exact: true });
    await expect(button).toHaveCSS("height", "32px");
    await expect(button).toHaveCSS("font-size", "12px");
  }
  await page.getByRole("button", { name: "暂停", exact: true }).click();
  await expect(page.locator(".task-workbench-task-head")).toContainText(
    "受理状态不明",
  );
  await expect(
    page.getByRole("button", { name: "恢复", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "重试剩余", exact: true }),
  ).toHaveCount(0);
  finish?.();
});

test("展开只增加输入空间，参考图仍逐个上传和移除", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await addNodeChoice(page, "图片");
  await page.locator(".image-preview").click();
  await page.getByRole("button", { name: "展开提示词", exact: true }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "添加参考图片", exact: true }).click();
  await (await chooser).setFiles("public/fixtures/demo/blue-hour.png");
  await expect(page.locator(".composer-ref-thumb img")).toBeVisible();
  await expect(page.locator(".reference-slot")).toHaveCount(0);
  await page.getByRole("button", { name: "收起提示词", exact: true }).click();
  await expect(page.getByTestId("image-composer")).not.toHaveClass(/expanded/);
  await page.getByRole("button", { name: "展开提示词", exact: true }).click();
  await expect(page.getByTestId("image-composer")).toHaveClass(/expanded/);
  await page.getByRole("button", { name: "移除参考图", exact: true }).click();
  await expect(page.locator(".composer-ref-thumb")).toHaveCount(0);
});

test("16 项批次在归档 10 项后暂停，剩余受理状态进入未知", async ({ page }) => {
  const counts: number[] = [];
  let release: (() => void) | undefined;
  await page.route(endpoint, async (route) => {
    const count = route.request().postDataJSON().n as number;
    counts.push(count);
    if (counts.length === 2)
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    await route
      .fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          data: Array.from({ length: count }, () => ({ b64_json: pixel })),
        }),
      })
      .catch(() => {});
  });
  await configure(page, 16);
  await submit(page);
  await page.getByRole("button", { name: "批准并提交" }).click();
  await workbench(page);
  await page.getByRole("tab", { name: "Generate" }).click();
  await expect(page.locator(".batch-cell.is-succeeded")).toHaveCount(10);
  await page.getByRole("button", { name: "暂停", exact: true }).click();
  await expect(page.locator(".task-workbench-task-head")).toContainText(
    "受理状态不明",
  );
  await expect(page.locator(".batch-cell.is-succeeded")).toHaveCount(10);
  release?.();
  await expect(page.locator(".batch-cell.is-succeeded")).toHaveCount(10);
  expect(counts).toEqual([10, 6]);
});

test("重复重试被锁定，重试任务再次重试后回填原始输出", async ({ page }) => {
  let requests = 0;
  let release: (() => void) | undefined;
  await page.route(endpoint, async (route) => {
    requests += 1;
    const attempt = requests;
    if (attempt === 2)
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    await route
      .fulfill({
        status: attempt < 3 ? 400 : 200,
        json:
          attempt < 3
            ? { error: { message: "fixture: rejected before acceptance" } }
            : { data: [{ b64_json: pixel }] },
      })
      .catch(() => {});
  });
  await configure(page, 1);
  await submit(page);
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect(page.locator(".project-task-failed")).toBeVisible();
  await workbench(page);
  await page.getByRole("tab", { name: "Generate" }).click();
  await page.getByRole("button", { name: "单项重试", exact: true }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect.poll(() => requests).toBe(2);
  const fencedRetry = page.getByRole("button", {
    name: "单项重试",
    exact: true,
  });
  await expect(fencedRetry).toBeDisabled();
  await expect(fencedRetry).toHaveAttribute("title", /已有重试任务/);
  await fencedRetry.evaluate((element: HTMLButtonElement) => element.click());
  await expect(page.locator(".task-queue-item")).toHaveCount(2);
  expect(requests).toBe(2);
  release?.();
  await page.locator(".task-queue-item").last().click();
  await expect(page.locator(".task-workbench-task-head")).toContainText("失败");
  await page.getByRole("button", { name: "单项重试", exact: true }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect.poll(() => requests).toBe(3);
  await page.locator(".task-queue-item").first().click();
  await expect(page.locator(".batch-cell.is-succeeded")).toHaveCount(1);
  await expect(page.locator(".task-workbench-task-head")).toContainText(
    "已完成",
  );
});

test("相同内容重新导入保持 AI 来源，SHA-256 去重和本地集合持久化", async ({
  page,
}) => {
  const preview = (
    await fs.readFile("public/fixtures/demo/blue-hour.png")
  ).toString("base64");
  await page.route(endpoint, (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ data: [{ b64_json: preview }] }),
    }),
  );
  await configure(page, 1);
  await submit(page);
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect(page.locator(".project-task-succeeded")).toBeVisible();
  await openFullWorkspaceAssets(page);
  await page
    .getByTestId("asset-panel")
    .locator("input[type=file]")
    .setInputFiles("public/fixtures/demo/blue-hour.png");
  await expect(page.locator(".asset-feedback")).toContainText("已导入 1 项");
  await page.getByLabel("来源筛选").selectOption("provider");
  await expect(page.locator(".asset-card")).toHaveCount(1);
  await page.locator(".asset-card").dblclick();
  await expect(page.locator(".asset-provenance")).toContainText("AI 生成");
  await expect(page.locator(".asset-provenance")).toContainText("image-test");
  await expect(page.locator(".asset-provenance")).toContainText("C2PA");
  await expect(page.locator(".asset-provenance")).toContainText("SynthID");
  await expect(page.locator(".asset-provenance")).toContainText(
    "未知 · 未回传",
  );
  await expect(page.locator(".asset-provenance")).toContainText("2 条");
  await page.getByRole("button", { name: "加入本地集合" }).click();
  const archived = await page.evaluate(
    () =>
      new Promise<{
        count: number;
        ai: boolean;
        prompt?: string;
        connection?: string;
      }>((resolve, reject) => {
        const open = indexedDB.open("kk-studio-assets", 1);
        open.onsuccess = () => {
          const db = open.result;
          const read = db.transaction("blobs").objectStore("blobs").getAll();
          read.onsuccess = () => {
            const rows = read.result;
            db.close();
            resolve({
              count: rows.length,
              ai: rows[0].metadata.isAiGenerated,
              prompt: rows[0].metadata.promptHash,
              connection: rows[0].metadata.provenance.connectionId,
            });
          };
          read.onerror = () => reject(read.error);
        };
        open.onerror = () => reject(open.error);
      }),
  );
  expect(archived.count).toBe(1);
  expect(archived.ai).toBe(true);
  expect(archived.prompt).toMatch(/^[a-f0-9]{64}$/);
  expect(archived.connection).toBeTruthy();
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await openFullWorkspaceAssets(page);
  await expect(page.locator(".asset-card")).toHaveCount(0);
  await page.getByLabel("来源筛选").selectOption("collection");
  await expect(page.locator(".asset-card")).toHaveCount(1);
  await page.getByLabel("来源筛选").selectOption("all");
  await expect(page.locator(".asset-card")).toHaveCount(0);
});

test("构建注入的 KK_FF_* 开关控制 Plan/Export 页签", async ({ page }) => {
  const buildFlags = {
    KK_FF_TASK_WORKBENCH_PLANNER:
      process.env.VITE_KK_FF_TASK_WORKBENCH_PLANNER ??
      process.env.KK_FF_TASK_WORKBENCH_PLANNER,
    KK_FF_TASK_WORKBENCH_EXPORT:
      process.env.VITE_KK_FF_TASK_WORKBENCH_EXPORT ??
      process.env.KK_FF_TASK_WORKBENCH_EXPORT,
  };
  const plannerEnabled = isEnabled("taskWorkbenchPlanner", buildFlags);
  const exportEnabled = isEnabled("taskWorkbenchExport", buildFlags);
  await page.goto("/");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.locator(".project-library-card").first().click();
  await workbench(page);
  const planTab = page.getByRole("tab", { name: "Plan", exact: true });
  const exportTab = page.getByRole("tab", { name: "Export", exact: true });
  await expect(planTab).toHaveCount(plannerEnabled ? 1 : 0);
  await expect(exportTab).toHaveCount(exportEnabled ? 1 : 0);
  if (plannerEnabled) {
    await planTab.click();
    await expect(planTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("stage-plan-panel")).toHaveCount(1);
  }
  if (exportEnabled) {
    await exportTab.click();
    await expect(exportTab).toHaveAttribute("aria-selected", "true");
  }
});
