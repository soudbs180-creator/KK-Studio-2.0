import { expect, test, type Page } from "@playwright/test";
import {
  CREATION_STORAGE_KEY,
  emptySnapshot,
  projectChatView,
  serializeCreationSnapshot,
} from "../../src/features/creation/model";
import { stageProject } from "../fixtures/stage-project";
import { prepareVisualStagePlan } from "../../src/domain/visualPlanCompiler";
import { step, visualPlan } from "../support/kvisPlanFixture";
import { productFidelityFixture } from "../support/kvisProductFidelityFixture";
import { expandSidebar } from "./helpers";

async function openPlans(
  page: Page,
  {
    empty = false,
    summaryOnly = false,
    visualReview = false,
    managedVisual = false,
    managedVisualSpend = 0,
    compositionGuide = false,
    productFidelity,
  }: {
    empty?: boolean;
    summaryOnly?: boolean;
    visualReview?: boolean;
    managedVisual?: boolean;
    managedVisualSpend?: number;
    compositionGuide?: boolean;
    productFidelity?: "valid" | "pixel-leak";
  } = {},
) {
  let project = stageProject(empty);
  for (const stage of project.stagePlans ?? [])
    for (const item of stage.stages.flatMap((s) => s.workItems))
      item.model = "stage-text-test";
  await page.route("http://127.0.0.1:19435/v1/chat/completions", (route) =>
    route.fulfill({
      contentType: "text/event-stream",
      body: 'data: {"choices":[{"delta":{"content":"已生成分镜"}}]}\n\ndata: [DONE]\n\n',
    }),
  );
  if (summaryOnly) {
    project.stagePlans![0].stages[1].workItems = [];
    project.stagePlans![0].stages[1].resultSummary = "阶段摘要需要调整";
    project.stagePlans![0].stages[2].workItems = [];
  }
  if (visualReview) {
    const [planning, , review] = project.stagePlans![0].stages;
    planning.status = "done";
    planning.planApprovedAt = planning.createdAt;
    planning.workItems[0].status = "succeeded";
    review.name = "独立视觉审核";
    review.workItems[0].kind = "text";
    review.workItems[0].visualStep = {
      id: "review",
      kind: "review",
      requiresAdapter: true,
    };
  }
  if (managedVisual || compositionGuide) {
    const guide = {
      ...step("guide", "control_prep", "visual_designer", [], "plan"),
      skillId: "visual.svg-composition-control",
    };
    const proposal = visualPlan([
      ...(compositionGuide ? [guide] : []),
      step(
        "generate",
        "generate",
        "visual_designer",
        compositionGuide ? [guide.stepId] : [],
      ),
    ]);
    if (compositionGuide)
      proposal.toolAndModelRouting.selectedSkillIds.push(guide.skillId);
    proposal.projectId = project.id;
    proposal.toolAndModelRouting = {
      ...proposal.toolAndModelRouting,
      primaryControlStrategy: "text_to_image",
      preferredModelId: "stage-text-test",
    };
    if (managedVisual) proposal.budgetAndFallback.maxEstimatedCostUsd = 2;
    project.stagePlans = [
      prepareVisualStagePlan(proposal, project.activeChatId!),
    ];
    if (managedVisualSpend) {
      const plan = project.stagePlans[0];
      plan.visual!.budgetEntries = [
        {
          id: crypto.randomUUID(),
          stageIndex: 0,
          workItemId: plan.stages[0].workItems[0].id,
          connectionId: "stage-text",
          quotedUsd: managedVisualSpend,
        },
      ];
    }
  }
  await page.goto("/");
  let productAssets: Awaited<ReturnType<typeof seedFidelityAssets>> | undefined;
  if (productFidelity) {
    productAssets = await seedFidelityAssets(
      page,
      productFidelity === "pixel-leak",
    );
    const now = Date.now() - 2000;
    const fixture = productFidelityFixture(
      project,
      productAssets.source.id,
      productAssets.candidate.id,
      now,
    );
    project = fixture.project;
    project.stagePlans = [
      prepareVisualStagePlan(fixture.proposal, project.activeChatId!, now),
    ];
  }
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), {
    key: CREATION_STORAGE_KEY,
    value: JSON.stringify(
      serializeCreationSnapshot({
        ...emptySnapshot(),
        version: 3,
        revision: Date.now(),
        activeProjectId: project.id,
        projects: [projectChatView(project)],
      }),
    ),
  });
  await page.evaluate(
    (visual) =>
      localStorage.setItem(
        "kk-studio-next:provider-connections:v1",
        JSON.stringify([
          {
            id: "stage-text",
            provider: "local fixture",
            displayName: "Stage text",
            kind: "user_byok",
            baseUrl: "http://127.0.0.1:19435/v1",
            protocol: "openai-chat",
            authMode: "none",
            credentialRef: "stage-local",
            model: "stage-text-test",
            state: "active",
            concurrencyLimit: 1,
            capabilities: {
              modalities: visual ? ["image"] : ["text"],
              operations: visual ? ["generate"] : ["chat", "generate"],
              async: false,
            },
          },
        ]),
      ),
    managedVisual,
  );
  await page.reload();
  if ((page.viewportSize()?.width ?? 1920) >= 768) await expandSidebar(page);
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page
    .locator(".project-library-card")
    .filter({ hasText: project.name })
    .click();
  await page.getByRole("button", { name: "打开任务列表" }).click();
  await page.getByRole("button", { name: "打开任务工作台" }).click();
  await page.getByRole("tab", { name: "Plan", exact: true }).click();
  return productAssets;
}

async function seedFidelityAssets(page: Page, corrupted: boolean) {
  return page.evaluate(async (leak) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#909090";
    ctx.fillRect(0, 0, 64, 64);
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("kk-studio-assets", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("blobs");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    async function archive() {
      const url = canvas.toDataURL("image/png");
      const blob = await (await fetch(url)).blob();
      const hash = await crypto.subtle.digest(
        "SHA-256",
        await blob.arrayBuffer(),
      );
      const sha256 = Array.from(new Uint8Array(hash), (value) =>
        value.toString(16).padStart(2, "0"),
      ).join("");
      const id = `asset-${sha256.slice(0, 24)}`;
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("blobs", "readwrite");
        tx.objectStore("blobs").put(
          {
            blob,
            metadata: {
              assetId: id,
              mime: "image/png",
              source: "upload",
              sha256,
              tags: [],
            },
          },
          id,
        );
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return { id, url };
    }
    try {
      const source = await archive();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, 4, 1);
      if (leak) ctx.fillRect(24, 24, 1, 1);
      return { source, candidate: await archive() };
    } finally {
      db.close();
    }
  }, corrupted);
}

async function savedPlan(page: Page) {
  return page.evaluate((key) => {
    const snapshot = JSON.parse(localStorage.getItem(key) ?? "{}");
    return snapshot.projects?.[0]?.stagePlans?.[0];
  }, CREATION_STORAGE_KEY);
}

test("KVIS 工作台批准构图准备后归档本地参考图并等待结果审批", async ({
  page,
}, testInfo) => {
  await openPlans(page, { compositionGuide: true });
  const overview = () =>
    page.evaluate((key) => {
      const project = JSON.parse(localStorage.getItem(key) ?? "{}")
        .projects?.[0];
      const plan = project?.stagePlans?.[0];
      return {
        status: plan?.stages[0].status,
        workAssetId: plan?.stages[0].workItems[0].assetId,
        references: project?.items.filter(({ id }: { id: string }) =>
          id.startsWith("kvis-guide-"),
        ),
        taskCount: project?.tasks.length,
        budgetEntries: plan?.visual?.budgetEntries,
      };
    }, CREATION_STORAGE_KEY);
  const original = await overview();
  expect(original).toMatchObject({ status: "plan_review", references: [] });
  const providerRequests: string[] = [];
  page.on("request", (request) => {
    if (/\/api\/pricing|\/v1\/(images|chat\/completions)/.test(request.url()))
      providerRequests.push(request.url());
  });
  await page.getByRole("button", { name: "核对并执行", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "批准结果", exact: true }),
  ).toBeVisible();
  await expect.poll(overview).toMatchObject({
    status: "result_review",
    workAssetId: expect.stringMatching(/^asset-/),
    references: [
      {
        kind: "image",
        referenceOnly: true,
        assetId: expect.stringMatching(/^asset-/),
      },
    ],
    taskCount: original.taskCount,
    budgetEntries: original.budgetEntries,
  });
  const archived = await overview();
  expect(archived.references[0].assetId).toBe(archived.workAssetId);
  expect(providerRequests).toEqual([]);
  await testInfo.attach("approved-guide-result", {
    body: await page.screenshot({ type: "jpeg", quality: 78 }),
    contentType: "image/jpeg",
  });
  const runtime = await page.evaluate(() => ({
    browser: navigator.userAgent,
    bundle: [...document.scripts].find(({ src }) =>
      src.includes("/assets/index-"),
    )?.src,
  }));
  await page.reload();
  await expect.poll(overview).toEqual(archived);
  const describeState = ({
    status,
    workAssetId,
    references,
    taskCount,
    budgetEntries,
  }: Awaited<ReturnType<typeof overview>>) => ({
    status,
    workAssetId,
    references: references.map(
      ({
        id,
        assetId,
        kind,
        referenceOnly,
        mediaWidth,
        mediaHeight,
      }: {
        id: string;
        assetId: string;
        kind: string;
        referenceOnly: boolean;
        mediaWidth: number;
        mediaHeight: number;
      }) => ({ id, assetId, kind, referenceOnly, mediaWidth, mediaHeight }),
    ),
    taskCount,
    budgetEntries: budgetEntries?.length ?? 0,
  });
  await testInfo.attach("approved-guide-runtime", {
    body: JSON.stringify(
      {
        ...runtime,
        sourceHead: testInfo.project.metadata.sourceHead,
        before: describeState(original),
        after: describeState(archived),
        reopened: describeState(await overview()),
        providerRequests,
      },
      null,
      2,
    ),
    contentType: "text/plain",
  });
});

test("产品保真接收掩码内编辑并用两张原件执行独立审核", async ({ page }) => {
  const assets = (await openPlans(page, { productFidelity: "valid" }))!;
  let reviews = 0;
  await page.route("http://127.0.0.1:19435/api/pricing", (route) =>
    route.fulfill({ json: { success: true, data: [], group_ratio: {} } }),
  );
  await page.route("http://127.0.0.1:19435/v1/chat/completions", (route) => {
    reviews++;
    const parts = route.request().postDataJSON().messages[0].content;
    expect(parts[0].text).toContain("岩灰音箱");
    expect(
      parts
        .slice(1)
        .map(({ image_url }: { image_url: { url: string } }) => image_url.url),
    ).toEqual([assets.candidate.url, assets.source.url]);
    const evidence = JSON.stringify({
      observations: [
        "component_count_and_topology",
        "product_identity_consistency",
        "product_proportion_geometry",
      ].map((category) => ({
        category,
        status: "passed",
        confidence: 0.98,
        evidenceSummary: "两份图像的主体部件、配色和比例对应。",
        violatedRuleId:
          category === "component_count_and_topology"
            ? "structure"
            : `product.speaker.${category}`,
      })),
      softScores: [
        "composition_and_whitespace",
        "material_and_lighting_realism",
        "brand_style_consistency",
        "visual_dna_alignment",
      ].map((category) => ({
        category,
        score: 0.91,
        confidence: 0.98,
        rationale: "保留机身材质。",
      })),
    });
    return route.fulfill({
      contentType: "text/event-stream",
      body: `data: ${JSON.stringify({ choices: [{ delta: { content: evidence } }] })}\n\ndata: [DONE]\n\n`,
    });
  });
  await page.getByRole("button", { name: "核对并执行", exact: true }).click();
  await expect
    .poll(async () => (await savedPlan(page)).stages[0].status)
    .toBe("result_review");
  expect(reviews).toBe(0);
  await page.getByRole("button", { name: "批准结果", exact: true }).click();
  await page.getByRole("button", { name: /阶段 2：独立视觉质量审核/ }).click();
  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toContain(`第 1 版的标准原图 ${assets.source.id}`);
    await dialog.accept();
  });
  await page
    .getByRole("button", { name: "执行已批准阶段", exact: true })
    .click();
  await expect
    .poll(async () => (await savedPlan(page)).stages[1].status)
    .toBe("result_review");
  const [report] = (await savedPlan(page)).visual.reviewReports;
  expect(report).toMatchObject({
    candidateAssetId: assets.candidate.id,
    verdict: "approved",
  });
  expect(report.hardChecks).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: "hard.unmasked-preservation",
        status: "passed",
        referenceAssetId: assets.source.id,
      }),
    ]),
  );
  expect(reviews).toBe(1);
  await page.getByRole("button", { name: "批准结果", exact: true }).click();
  await expect
    .poll(async () => (await savedPlan(page)).stages[1].status)
    .toBe("done");
});

test("产品保护区单像素污染会在审核请求前拒绝", async ({ page }) => {
  await openPlans(page, { productFidelity: "pixel-leak" });
  const initial = await savedPlan(page);
  let reviewCalls = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/chat/completions")) reviewCalls++;
  });
  await page.getByRole("button", { name: "核对并执行", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "阶段计划" }).getByRole("alert"),
  ).toContainText("非编辑区域发生像素变化");
  expect(await savedPlan(page)).toEqual(initial);
  expect(reviewCalls).toBe(0);
});

test("视觉方案关闭预算确认后仍待审批，无法发送任务", async ({ page }) => {
  await openPlans(page, { managedVisual: true });
  const original = await savedPlan(page);
  const panel = page.getByTestId("stage-plan-panel");
  await expect(panel).toContainText("1:1 · 文生图");
  await expect(panel).not.toContainText("text_to_image");
  let posts = 0;
  await page.route("**/v1/images/generations", (route) => {
    posts += 1;
    return route.abort();
  });
  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toContain("方案上限：2 USD");
    expect(dialog.message()).toContain("未提供可核对的报价");
    await dialog.dismiss();
  });
  await page.getByRole("button", { name: "核对并执行", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "阶段计划" }).getByRole("alert"),
  ).toContainText("未确认本阶段预算");
  expect(await savedPlan(page)).toEqual(original);
  expect(posts).toBe(0);
});

test("目录估算与累计费用超出预算时明确提示，取消不提交", async ({ page }) => {
  await page.route("http://127.0.0.1:19435/api/pricing", (route) =>
    route.fulfill({
      json: {
        success: true,
        data: [
          {
            model_name: "stage-text-test",
            quota_type: 1,
            model_price: 0.08,
            enable_groups: ["default"],
          },
        ],
        group_ratio: { default: 1 },
      },
    }),
  );
  await openPlans(page, { managedVisual: true, managedVisualSpend: 1.95 });
  let posts = 0;
  await page.route("**/v1/images/generations", (route) => {
    posts += 1;
    return route.abort();
  });
  const message = page.waitForEvent("dialog").then(async (dialog) => {
    const message = dialog.message();
    await dialog.dismiss();
    return message;
  });
  await page.getByRole("button", { name: "核对并执行", exact: true }).click();
  const text = await message;
  expect(text).toContain("目录估算 0.08 USD");
  expect(text).toContain("待核对估算 1.95 USD");
  expect(text).toContain("剩余 0.05 USD");
  expect(text).toContain("预计超过剩余预算");
  await expect(
    page.getByRole("region", { name: "阶段计划" }).getByRole("alert"),
  ).toContainText("未确认本阶段预算");
  expect(posts).toBe(0);
});

test("计划默认展示目标与操作，执行标识按需展开", async ({ page }) => {
  await openPlans(page);
  const plan = page.getByRole("region", { name: "阶段计划" });
  const execute = plan.getByRole("button", { name: "核对并执行", exact: true });
  await expect(execute).toBeVisible();
  await expect(plan.getByText("模型：stage-text-test")).toBeHidden();
  await expect(plan.getByRole("combobox", { name: "准入策略" })).toBeHidden();
  await plan.locator("summary", { hasText: "执行详情" }).click();
  await expect(plan.getByText("模型：stage-text-test")).toBeVisible();
  await expect(execute).toBeEnabled();
});

test("视觉审核等待上阶段验收，缺少专用能力时保留原状态", async ({ page }) => {
  await openPlans(page, { visualReview: true });
  const review = page.getByRole("button", { name: /阶段 3：独立视觉审核/ });
  const run = page.getByRole("button", { name: "执行已批准阶段", exact: true });
  const alert = page
    .getByRole("region", { name: "阶段计划" })
    .getByRole("alert");
  await review.click();
  const initial = await savedPlan(page);
  await run.click();
  await expect(alert).toContainText("前一阶段结果尚未通过审批");
  expect(await savedPlan(page)).toEqual(initial);
  await page.getByRole("button", { name: /阶段 2：画面结果/ }).click();
  await page.getByRole("button", { name: "批准结果", exact: true }).click();
  await expect
    .poll(async () => (await savedPlan(page))?.stages[1].status)
    .toBe("done");
  await review.click();
  const approved = await savedPlan(page);
  await run.click();
  await expect(alert).toContainText("尚未接入专用能力，未发送任务");
  expect(await savedPlan(page)).toEqual(approved);
});

test("批准计划签发 Mandate 并只提交一次真实任务，结果待审且重载保留", async ({
  page,
}) => {
  await openPlans(page);
  const approve = page.getByRole("button", {
    name: "核对并执行",
    exact: true,
  });
  await approve.click();
  await expect
    .poll(async () => (await savedPlan(page))?.stages[0].status)
    .toBe("result_review");
  const plan = await savedPlan(page);
  expect(plan.stages[0].executionMandate.authorizedBy).toBe("User");
  expect(plan.stages[0].workItems[0].taskId).toBeTruthy();
  expect(plan.stages[0].workItems[0].status).toBe("succeeded");
  await page.reload();
  expect((await savedPlan(page)).stages[0].workItems[0].taskId).toBe(
    plan.stages[0].workItems[0].taskId,
  );
});

test("计划拒绝和解除阻断沿用原计划，仍须再次审批", async ({ page }) => {
  await openPlans(page);
  await page.getByRole("button", { name: "拒绝计划", exact: true }).click();
  await expect
    .poll(async () => (await savedPlan(page))?.stages[0].status)
    .toBe("blocked");
  await page.getByRole("button", { name: "解除阻断", exact: true }).click();
  await expect
    .poll(async () => (await savedPlan(page))?.stages[0].status)
    .toBe("doing");
  expect((await savedPlan(page)).stages[0].planApprovedAt).toBeUndefined();
  await expect(page.getByRole("region", { name: "阶段计划" })).toContainText(
    "计划审批尚未通过",
  );
  await page
    .getByRole("button", { name: "重新提交计划审批", exact: true })
    .dblclick();
  await expect
    .poll(async () => (await savedPlan(page))?.stages[0].status)
    .toBe("plan_review");
  expect((await savedPlan(page)).revision).toBe(4);
  expect((await savedPlan(page)).stages[0].planApprovedAt).toBeUndefined();
  await page.getByRole("button", { name: "核对并执行", exact: true }).click();
  await expect
    .poll(async () => (await savedPlan(page))?.stages[0].planApprovedAt)
    .toBeTruthy();
  expect((await savedPlan(page)).revision).toBeGreaterThanOrEqual(5);
  await expect
    .poll(async () => (await savedPlan(page))?.stages[0].status)
    .toBe("result_review");
  expect((await savedPlan(page)).stages[0].workItems[0].taskId).toBeTruthy();
});

test("无工作项的合法结果阶段可以拒绝摘要并保存", async ({ page }) => {
  await openPlans(page, { summaryOnly: true });
  await page.getByRole("button", { name: /阶段 2：画面结果/ }).click();
  await page.getByRole("button", { name: "返工结果", exact: true }).click();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await page
    .getByRole("button", { name: "确认拒绝阶段结果", exact: true })
    .click();
  await expect
    .poll(async () => (await savedPlan(page))?.stages[1].status)
    .toBe("doing");
  expect((await savedPlan(page)).stages[1].resultSummary).toBeUndefined();
  expect((await savedPlan(page)).stages[1].workItems).toEqual([]);
  await expect(
    page.getByRole("region", { name: "阶段计划" }).getByRole("status"),
  ).toBeVisible();
});

test("有工作项的结果拒绝仍需选择返工范围", async ({ page }) => {
  await openPlans(page);
  await page.getByRole("button", { name: /阶段 2：画面结果/ }).click();
  await page.getByRole("button", { name: "返工结果", exact: true }).click();
  await page
    .getByRole("checkbox", { name: "返工 work-image", exact: true })
    .uncheck();
  await expect(
    page.getByRole("button", { name: "确认返工", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByText("请至少选择一个返工工作项。", { exact: true }),
  ).toBeVisible();
});

test("结果返工保留原提示词并重置依赖结果", async ({ page }) => {
  await openPlans(page);
  await page.getByRole("button", { name: /阶段 2：画面结果/ }).click();
  await page.getByRole("button", { name: "返工结果", exact: true }).click();
  await expect(page.getByText("确认返工范围", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "确认返工", exact: true }).click();
  await expect
    .poll(async () => (await savedPlan(page))?.stages[1].status)
    .toBe("doing");
  const plan = await savedPlan(page);
  expect(plan.stages[1].workItems[0].status).toBe("queued");
  expect(plan.stages[1].workItems[0].prompt).toBe("保留原始产品提示词");
  expect(plan.stages[2].workItems[0].status).toBe("queued");
});

test("保存失败持续显示原因，审批不宣称已保存", async ({ page }) => {
  await openPlans(page);
  await expect(page.locator(".project-save-state")).toHaveText("已保存");
  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      if (args[1] === "readwrite")
        throw new DOMException(
          "stage fixture write failed",
          "QuotaExceededError",
        );
      return original.apply(this, args);
    };
  });
  await page.getByRole("button", { name: "核对并执行", exact: true }).click();
  const panel = page.getByRole("region", { name: "阶段计划" });
  await expect(panel).toContainText("请先处理项目恢复提示");
  await expect(panel.getByRole("status")).toHaveCount(0);
  await page.getByRole("button", { name: /阶段 2：画面结果/ }).click();
  await expect(
    page.getByRole("button", { name: "批准结果", exact: true }),
  ).toBeDisabled();
});

test("离线执行保留授权与失败回执，不把未提交任务当成成功", async ({ page }) => {
  await openPlans(page);
  await page.context().setOffline(true);
  const approve = page.getByRole("button", {
    name: "核对并执行",
    exact: true,
  });
  await approve.focus();
  await approve.press("Enter");
  await expect
    .poll(async () => (await savedPlan(page))?.stages[0].status)
    .toBe("blocked");
  expect((await savedPlan(page)).stages[0].executionMandate.authorizedBy).toBe(
    "User",
  );
  await expect(
    page.getByRole("region", { name: "阶段计划" }).getByRole("alert"),
  ).toBeVisible();
});

for (const width of [1099, 1920]) {
  test(`${width}px 阶段审批视图没有水平溢出`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1080 });
    await openPlans(page);
    const panel = page.getByRole("region", { name: "阶段计划" });
    const geometry = await panel.evaluate((element) => ({
      width: element.clientWidth,
      scroll: element.scrollWidth,
    }));
    expect(geometry.scroll).toBeLessThanOrEqual(geometry.width + 1);
    await page.screenshot({
      path: test.info().outputPath(`stage-workbench-${width}.png`),
      fullPage: true,
    });
  });
}

test("结果审批通过后显示完成进度", async ({ page }) => {
  await openPlans(page);
  await page.getByRole("button", { name: /阶段 2：画面结果/ }).click();
  await page.getByRole("button", { name: "批准结果", exact: true }).click();
  await expect
    .poll(async () => (await savedPlan(page))?.stages[1].status)
    .toBe("done");
  await expect(page.getByRole("region", { name: "阶段计划" })).toContainText(
    "1 / 3 阶段已完成",
  );
});

test("空项目显示明确计划来源且保留单一任务队列", async ({ page }) => {
  await openPlans(page, { empty: true });
  await expect(page.getByRole("region", { name: "阶段计划" })).toContainText(
    "暂无阶段计划",
  );
  await expect(page.locator(".task-queue-item")).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: "核对并执行",
      exact: true,
    }),
  ).toHaveCount(0);
});

test("窄屏阶段授权可真实提交并展示结果审批", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await openPlans(page);
  const approve = page.getByRole("button", {
    name: "核对并执行",
    exact: true,
  });
  await approve.scrollIntoViewIfNeeded();
  await approve.click();
  await expect
    .poll(async () => (await savedPlan(page))?.stages[0].status)
    .toBe("result_review");
  await page.screenshot({
    path: test.info().outputPath("stage-workbench-390.png"),
    fullPage: true,
  });
});

test("阶段监督按需展开，可切换模式并保存，不注入示例工单", async ({ page }) => {
  await openPlans(page);
  const policy = page.getByRole("combobox", { name: "准入策略", exact: true });
  await page.locator("summary", { hasText: "阶段监督" }).click();
  await policy.click();
  await page.getByRole("option", { name: "自动", exact: true }).click();
  await expect(policy).toContainText("自动");
  await policy.click();
  await page.getByRole("option", { name: "观察", exact: true }).click();
  await expect(page.getByRole("region", { name: "阶段监督" })).toContainText(
    "暂无观察记录",
  );
  await policy.click();
  await page.getByRole("option", { name: "关闭", exact: true }).click();
  await expect(policy).toContainText("关闭");
  await page.reload();
  if ((page.viewportSize()?.width ?? 1920) >= 768) await expandSidebar(page);
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page
    .locator(".project-library-card")
    .filter({ hasText: "阶段审批项目" })
    .click();
  await page.getByRole("button", { name: "打开任务列表" }).click();
  await page.getByRole("button", { name: "打开任务工作台" }).click();
  await page.getByRole("tab", { name: "Plan", exact: true }).click();
  await page.locator("summary", { hasText: "阶段监督" }).click();
  await expect(
    page.getByRole("combobox", { name: "准入策略", exact: true }),
  ).toContainText("关闭");
});
