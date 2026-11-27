import assert from "node:assert/strict";
import test from "node:test";
import {
  visualPlanSchema,
  type VisualReviewReport,
} from "../../packages/creation-contracts/index.ts";
import { createProject, createTask } from "../../src/domain/creationModel.ts";
import { normalizeStagePlan } from "../../src/domain/stagePlan.ts";
import { prepareVisualStagePlan } from "../../src/domain/visualPlanCompiler.ts";
import {
  createStageOrchestrator,
  visualDirectionRows,
} from "../../src/features/agent/index.ts";
import { collectReferencedAssetIds } from "../../src/features/projects/index.ts";
import { emptySnapshot } from "../../src/features/creation/index.ts";
import { goal, model, step, visualPlan } from "../support/kvisPlanFixture.ts";

function setup() {
  const drafts = ["draft-a", "draft-b", "draft-c"];
  const project = createProject({
    prompt: goal,
    model,
    kind: "image",
    attachments: [],
  });
  const proposal = visualPlan([
    ...drafts.map((name) => step(name, "generate", "visual_designer")),
    step("review", "review", "visual_reviewer", drafts),
    step("finish", "generate", "visual_designer", ["review"]),
  ]);
  proposal.projectId = project.id;
  proposal.toolAndModelRouting.primaryControlStrategy = "text_to_image";
  proposal.budgetAndFallback.maxEstimatedCostUsd = 1;
  proposal.directionComparison = {
    drafts: drafts.map((stepId) => ({ stepId, brief: `独立构图 ${stepId}` })),
    reviewStepId: "review",
    finishStepId: "finish",
    draftSize: "512x512",
  };
  return { project, proposal };
}

test("comparison declares one bounded direction gate and an independent draft for each option", () => {
  const { project, proposal } = setup();
  const plan = prepareVisualStagePlan(proposal, project.activeChatId);
  assert.deepEqual(
    plan.stages.map(({ name }) => name),
    ["方向草稿", "方向比选", "所选方向精绘"],
  );
  assert.deepEqual(
    plan.stages[0].workItems.map(({ params }) => params?.count),
    [1, 1, 1],
  );
  assert.equal(plan.stages[0].workItems[1].params?.imageSize, "512x512");
  assert.match(plan.stages[0].workItems[1].prompt, /独立构图 draft-b/);
  assert.equal(plan.stages[2].approvalGate, "plan");
  assert.equal(plan.stages[2].workItems[0].params?.imageSize, "1024x1024");
  proposal.taskDependencies.at(-1)!.dependsOn = ["draft-a"];
  assert.equal(visualPlanSchema.safeParse(proposal).success, false);
});

test("mixed reports retain complete evidence and only an explicit approved direction unlocks the next gate", () => {
  const { project, proposal } = setup();
  const plan = prepareVisualStagePlan(proposal, project.activeChatId);
  project.stagePlans = [plan];
  plan.stages[0].status = "done";
  plan.stages[0].planApprovedAt = 1;
  const reports: VisualReviewReport[] = [];
  for (const [index, work] of plan.stages[0].workItems.entries()) {
    const assetId = `asset-${String(index + 1).repeat(24)}`;
    const task = {
      ...createTask(project),
      status: "succeeded" as const,
      outputs: [{ index: 0, status: "succeeded" as const, assetId }],
    };
    project.tasks.push(task);
    project.items.push({
      id: `canvas-${work.id}`,
      kind: "image",
      title: work.id,
      description: "草稿",
      assetId,
    });
    Object.assign(work, { status: "succeeded", assetId, taskId: task.id });
    const reject = index === 2;
    reports.push({
      schemaVersion: 1,
      reportId: `report-${index}`,
      planId: plan.id,
      candidateAssetId: assetId,
      reviewedAt: "2026-11-27T00:00:00Z",
      verdict: reject ? "rejected_replan" : "approved",
      overallSoftScore: reject ? 1 : 0.9 - index * 0.1,
      requiresHumanJudgment: false,
      summary: `方向证据 ${index}`,
      hardChecks: [
        {
          id: "hard.structure",
          category: "component_count_and_topology",
          status: reject ? "failed" : "passed",
          violatedRuleId: "structure",
          evidenceSummary: `结构依据 ${index}`,
          confidence: 0.98,
          remediation: reject ? "replan_optics_or_pose" : "none",
          requiresHumanJudgment: false,
        },
      ],
      softScores: [
        {
          category: "composition_and_whitespace",
          score: 0.9,
          status: "passed",
          rationale: "主体周边有留白",
          confidence: 0.95,
        },
      ],
    });
  }
  let current = project;
  const orchestrator = createStageOrchestrator({
    getProject: () => current,
    commit: (p) => {
      current = p;
    },
  });
  assert.throws(
    () =>
      orchestrator.requestStageApproval(
        plan.id,
        2,
        "plan",
        plan.revision,
        project.id,
      ),
    /请先选定/,
  );
  const approved = orchestrator.recordVisualReviews({
    planId: plan.id,
    stageIndex: 1,
    workItemId: "review",
    expectedRevision: plan.revision,
    reports,
    repairOnly: false,
  });
  assert.equal(approved.approved, true);
  const recorded = current.stagePlans![0];
  assert.deepEqual(recorded.visual?.reviewReports, reports);
  const ready = orchestrator.requestStageApproval(
    plan.id,
    1,
    "result",
    recorded.revision,
    project.id,
  );
  const input = {
    planId: plan.id,
    stageIndex: 1,
    expectedRevision: ready.revision,
    gate: "result" as const,
    decision: "approve" as const,
  };
  assert.deepEqual(
    visualDirectionRows(ready).map(({ grade }) => grade),
    ["A", "A", "C"],
  );
  assert.throws(() => orchestrator.decideStage(input, project.id), /选定一个/);
  assert.throws(
    () =>
      orchestrator.decideStage(
        { ...input, directionReportId: "report-2" },
        project.id,
      ),
    /选定一个/,
  );
  const chosen = orchestrator.decideStage(
    { ...input, directionReportId: "report-1" },
    project.id,
  );
  assert.equal(chosen.visual?.directionSelection?.draftStepId, "draft-b");
  assert.equal(chosen.stages[2].status, "plan_review");
  assert.match(chosen.stages[2].workItems[0].reworkPrompt ?? "", /方向 B/);
  assert.equal(
    normalizeStagePlan(JSON.parse(JSON.stringify(chosen)))?.visual
      ?.reviewReports?.[2].hardChecks[0].evidenceSummary,
    "结构依据 2",
  );
  assert(
    collectReferencedAssetIds({
      ...emptySnapshot(),
      projects: [current],
    }).includes(reports[1].candidateAssetId),
  );
  assert.throws(
    () =>
      orchestrator.decideStage(
        { ...input, directionReportId: "report-0" },
        project.id,
      ),
    /revision|已变化/i,
  );
});
