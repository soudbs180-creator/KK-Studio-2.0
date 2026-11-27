import assert from "node:assert/strict";
import test from "node:test";
import { catalogCost } from "../../src/app/appVisualBudget.ts";
import { createProject, createTask } from "../../src/domain/creationModel.ts";
import { visualPlanBudget } from "../../src/domain/visualPlanBudget.ts";
import { prepareVisualStagePlan } from "../../src/domain/visualPlanCompiler.ts";
import { createStageOrchestrator } from "../../src/features/agent/index.ts";
import { goal, model, step, visualPlan } from "../support/kvisPlanFixture.ts";

const asset = "asset-aaaaaaaaaaaaaaaaaaaaaaaa";

function fixture() {
  const project = createProject({
    prompt: goal,
    model,
    kind: "image",
    attachments: [],
  });
  const proposal = visualPlan([
    step("first", "generate", "visual_designer", [], "result"),
    step("second", "generate", "visual_designer", ["first"]),
  ]);
  proposal.projectId = project.id;
  const plan = prepareVisualStagePlan(proposal, project.activeChatId);
  project.stagePlans = [plan];
  return { project, plan };
}

test("fixed-rate catalog pricing preserves incomplete account groups and rejects token rates", () => {
  const modelRow = {
    model_name: "image",
    quota_type: 1,
    model_price: 0.05,
    enable_groups: ["default", "other"],
  };
  const result = {
    success: true,
    data: [modelRow],
    group_ratio: { default: 1, other: 2 },
  };
  assert.deepEqual(catalogCost(result, "image", 3), {
    amount: 0.05 * 2 * 3,
    complete: true,
  });
  assert.deepEqual(
    catalogCost({ ...result, group_ratio: { default: 1 } }, "image", 2),
    { amount: 0.1, complete: false },
  );
  assert.equal(
    catalogCost(
      { ...result, data: [{ ...modelRow, quota_type: 0 }] },
      "image",
      1,
    ),
    undefined,
  );
  assert.equal(
    catalogCost({ ...result, data: [modelRow, modelRow] }, "image", 1),
    undefined,
  );
});

test("stage reservations carry forward, and a verified actual supersedes the matching estimate once", () => {
  const { project, plan } = fixture();
  const task = { ...createTask(project), providerConnectionId: "local" };
  const receipt = {
    kind: "actual" as const,
    amount: 0.032,
    currency: "USD",
    source: "provider" as const,
    providerId: "vendor",
    taskId: task.id,
    idempotencyKey: task.idempotencyKey,
    receiptId: "invoice-1",
    receivedAt: 1,
  };
  const first = plan.stages[0].workItems[0];
  first.taskId = task.id;
  plan.visual!.budgetEntries = [
    {
      id: crypto.randomUUID(),
      stageIndex: 0,
      workItemId: first.id,
      connectionId: "local",
      taskId: task.id,
      quotedUsd: 0.04,
    },
    {
      id: crypto.randomUUID(),
      stageIndex: 1,
      workItemId: plan.stages[1].workItems[0].id,
      connectionId: "local",
    },
  ];
  assert.deepEqual(
    visualPlanBudget(plan, [{ ...task, actualCostReceipt: receipt }]),
    {
      actualUsd: 0.032,
      reservedUsd: 0,
      unknown: 1,
      accountedUsd: 0.032,
    },
  );
  assert.deepEqual(
    visualPlanBudget(plan, [
      {
        ...task,
        actualCostReceipt: { ...receipt, source: "fixture" },
        actualCostUsd: 999,
      },
    ]),
    {
      actualUsd: 0,
      reservedUsd: 0.04,
      unknown: 1,
      accountedUsd: 0.04,
    },
  );
});

test("takeover keeps unresolved supplier identities and binds the current reference revision", () => {
  const { project, plan } = fixture();
  plan.visual!.proposal.preservedContent.sourceAssetId = asset;
  project.items = [
    {
      id: "reference",
      assetId: asset,
      kind: "image",
      title: "参考",
      description: "",
      node_rev: 1,
    },
  ];
  const first = plan.stages[0],
    second = plan.stages[1];
  first.status = "done";
  first.planApprovedAt = 1;
  first.workItems[0].status = "succeeded";
  first.workItems[0].assetId = asset;
  const unresolved = {
    ...createTask(project),
    status: "unknown" as const,
    providerConnectionId: "local",
  };
  project.tasks = [unresolved];
  second.workItems[0].taskId = unresolved.id;
  second.workItems[0].status = "cancelled";
  let current = project;
  const orchestrator = createStageOrchestrator({
    getProject: () => current,
    commit: (p) => {
      current = p;
    },
  });
  const takeover = orchestrator.takeOverVisualPlan(project.id, plan.id);
  const next = { ...current, items: [{ ...current.items[0], node_rev: 2 }] };
  current = next;
  const resumed = orchestrator.replanVisualTakeover(
    project.id,
    plan.id,
    takeover.revision,
  );
  assert.equal(resumed.visual!.referenceNodes![0].revision, 2);
  assert.equal(resumed.stages[0].workItems[0].assetId, asset);
  assert.equal(resumed.stages[1].status, "plan_review");
  assert.equal(resumed.stages[1].workItems[0].taskId, unresolved.id);
  assert.equal(visualPlanBudget(resumed, current.tasks).unknown, 1);
  assert.throws(
    () =>
      orchestrator.replanVisualTakeover(project.id, plan.id, takeover.revision),
    /revision|已变化/i,
  );
});
