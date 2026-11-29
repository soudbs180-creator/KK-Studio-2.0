import assert from "node:assert/strict";
import test from "node:test";
import { createProject, createTask } from "../../src/domain/creationModel.ts";
import { rectangleMask } from "../../src/domain/imageEditMask.ts";
import { normalizeStagePlan } from "../../src/domain/stagePlan.ts";
import { prepareVisualStagePlan } from "../../src/domain/visualPlanCompiler.ts";
import { evaluateVisualReview } from "../../src/domain/visualReviewEngine.ts";
import { VISUAL_SOFT_SCORE_CATEGORIES } from "../../packages/creation-contracts/visualReview.ts";
import {
  createStageExecution,
  createStageOrchestrator,
  findVisualRepairStage,
  type StageVisualReviewRequest,
} from "../../src/features/agent/index.ts";
import { collectReferencedAssetIds } from "../../src/features/projects/index.ts";
import { emptySnapshot } from "../../src/features/creation/index.ts";
import { goal, model, step, visualPlan } from "../support/kvisPlanFixture.ts";

const first = "asset-aaaaaaaaaaaaaaaaaaaaaaaa";
const second = "asset-bbbbbbbbbbbbbbbbbbbbbbbb";
const repaired = "asset-cccccccccccccccccccccccc";
const repairedAgain = "asset-dddddddddddddddddddddddd";
const softScoreInputs = Object.fromEntries(
  VISUAL_SOFT_SCORE_CATEGORIES.map((category) => [
    category,
    { score: 1, confidence: 1, rationale: "明确可见" },
  ]),
);

function host(
  mode: {
    stale?: boolean;
    rejectRepair?: boolean;
    noPixelEvidence?: boolean;
  } = {},
) {
  let project = createProject({
    prompt: goal,
    model,
    kind: "image",
    attachments: [],
  });
  const proposal = visualPlan([
    step("generate", "generate", "visual_designer"),
    step("review", "review", "visual_reviewer", ["generate"]),
  ]);
  proposal.projectId = project.id;
  proposal.outputSpec.count = 2;
  const p = prepareVisualStagePlan(proposal, project.activeChatId!);
  const task = createTask(project);
  function output(assetId: string, index = 0) {
    return {
      assetId,
      index,
      status: "succeeded" as const,
      model,
      createdAt: Date.now(),
    };
  }
  project = {
    ...project,
    tasks: [
      {
        ...task,
        status: "succeeded",
        requestedOutputs: 2,
        completedOutputs: 2,
        outputs: [output(first), output(second, 1)],
      },
    ],
    stagePlans: [p],
  };
  p.stages[0].planApprovedAt = Date.now();
  p.stages[0].status = "done";
  Object.assign(p.stages[0].workItems[0], {
    status: "succeeded",
    assetId: first,
    taskId: task.id,
  });
  const getProject = () => project;
  const commit = (next: typeof project) => {
    project = next;
  };
  const orchestrator = createStageOrchestrator({ getProject, commit });
  const scopes: string[][] = [];
  const execution = createStageExecution({
    getProject,
    commit,
    orchestrator,
    async flush() {},
    resolveConnection: () => {
      throw Error("review must use the reviewer port");
    },
    generate: async () => {
      throw Error("review must not generate");
    },
    cancelTask: () => {},
    async reviewVisualWork(input: StageVisualReviewRequest) {
      scopes.push(input.candidates.map((item) => item.candidateAssetId));
      if (mode.stale) {
        project = { ...project, items: [...project.items] };
      }
      return input.candidates.map((target, index) => {
        const fails =
          target.candidateAssetId === second ||
          (target.repairTask && mode.rejectRepair);
        const plan =
          target.repairTask && !mode.noPixelEvidence
            ? {
                ...input.plan,
                reviewStandards: {
                  ...input.plan.reviewStandards,
                  requireUnmaskedPixelZeroDiff: true,
                },
              }
            : input.plan;
        return evaluateVisualReview({
          reportId: `report-${scopes.length}-${index}`,
          plan,
          candidateAssetId: target.candidateAssetId,
          pixelReferenceAssetId: target.repairTask?.imageEdit?.sourceAssetId,
          pixelPreservation: target.repairTask
            ? { intact: true, mutatedPixelCount: 0, maxChannelDelta: 0 }
            : undefined,
          visionObservations: [
            {
              category: "component_count_and_topology",
              status: fails ? "failed" : "passed",
              confidence: 1,
              violatedRuleId: "structure",
              evidenceSummary: fails ? "主体缺少组件" : "结构符合",
              region: fails
                ? { x: 0.2, y: 0.2, width: 0.3, height: 0.3 }
                : undefined,
              repairInstruction: fails ? "补齐组件" : undefined,
            },
          ],
          softScoreInputs,
        });
      });
    },
  });
  const currentPlan = () => project.stagePlans![0];
  function addRepair({
    before = second,
    after = repaired,
    chat = p.visual!.chatId,
    widen = false,
  } = {}) {
    const pin = project.reviewComments?.find(
      (row) =>
        row.assetId === before && row.reviewTaskId && row.status === "open",
    );
    assert(pin?.region);
    const repair = createTask(project);
    const region = `review-${pin.id}`.slice(0, 120);
    project = {
      ...project,
      tasks: [
        ...project.tasks,
        {
          ...repair,
          id: `repair-${project.tasks.length}`,
          originChatId: chat,
          status: "succeeded",
          completedOutputs: 1,
          outputs: [output(after)],
          imageEdit: {
            sourceAssetId: before,
            groupId: repair.id,
            nativeMask: true,
            crop: { x: 0, y: 0, width: 10, height: 10, regionIds: [region] },
            document: {
              width: 10,
              height: 10,
              regions: [
                {
                  id: region,
                  runs: rectangleMask(
                    10,
                    10,
                    { x: widen ? 0 : 2, y: 2 },
                    { x: 5, y: 5 },
                  ),
                },
              ],
            },
          },
        },
      ],
    };
  }
  return {
    getProject,
    commit,
    currentPlan,
    proposal,
    scopes,
    addRepair,
    run: (repairOnly = false) =>
      execution.execute(project.id, {
        planId: p.id,
        stageIndex: 1,
        expectedRevision: currentPlan().revision,
        repairOnly,
      }),
  };
}

test("multi-candidate review keeps each verdict and reruns only a verified local repair", async () => {
  const runtime = host();
  await assert.rejects(runtime.run(), /1 \/ 2 通过/);
  assert.deepEqual(runtime.scopes, [[first, second]]);
  assert.equal(runtime.currentPlan().stages[1].status, "blocked");
  const durable = normalizeStagePlan(
    JSON.parse(JSON.stringify(runtime.currentPlan())),
  )!;
  assert.equal(durable.stages[1].workItems[0].visualReviewReceipts?.length, 2);
  runtime.commit({ ...runtime.getProject(), stagePlans: [durable] });
  runtime.addRepair();
  assert(findVisualRepairStage(runtime.getProject()));
  await runtime.run(true);
  assert.deepEqual(runtime.scopes, [[first, second], [repaired]]);
  assert.equal(runtime.currentPlan().stages[1].status, "result_review");
  const review =
    runtime.currentPlan().stages[1].workItems[0].visualReviewReceipts!;
  assert.deepEqual(
    review.map((row) => row.verdict),
    ["approved", "needs_targeted_repair", "approved"],
  );
  assert.equal(review[2].previousAssetId, second);
  assert.equal(
    runtime.getProject().reviewComments?.find((row) => row.assetId === second)
      ?.status,
    "done",
  );
  assert(
    collectReferencedAssetIds({
      ...emptySnapshot(),
      projects: [runtime.getProject()],
    }).includes(repaired),
  );
  assert.equal(findVisualRepairStage(runtime.getProject()), undefined);
});

test("wrong-chat and expanded masks cannot authorize automatic review", async () => {
  const runtime = host();
  await assert.rejects(runtime.run(), /1 \/ 2 通过/);
  runtime.addRepair({ chat: "other-chat" });
  runtime.addRepair({ widen: true });
  assert.equal(findVisualRepairStage(runtime.getProject()), undefined);
  await assert.rejects(runtime.run(true), /与该审核绑定/);
  assert.deepEqual(runtime.scopes, [[first, second]]);
});

test("a proposed repair approval without proof of preserved pixels stays blocked", async () => {
  const runtime = host({ noPixelEvidence: true });
  await assert.rejects(runtime.run(), /1 \/ 2 通过/);
  runtime.addRepair();
  await assert.rejects(runtime.run(true), /像素证据不一致/);
  assert.equal(runtime.currentPlan().stages[1].status, "blocked");
  assert.equal(
    runtime.currentPlan().stages[1].workItems[0].visualReviewReceipts?.length,
    2,
  );
});

test("a changed canvas cannot accept a review in flight", async () => {
  const runtime = host({ stale: true });
  await assert.rejects(runtime.run(), /画布已变化/);
  assert.equal(
    runtime.currentPlan().stages[1].workItems[0].visualReviewReceipts,
    undefined,
  );
});

test("local review honors the plan's maximum repair iterations", async () => {
  const runtime = host({ rejectRepair: true });
  runtime.proposal.budgetAndFallback.maxIterations = 1;
  runtime.currentPlan().visual!.proposal.budgetAndFallback.maxIterations = 1;
  await assert.rejects(runtime.run(), /1 \/ 2 通过/);
  runtime.addRepair();
  await assert.rejects(runtime.run(true), /1 \/ 2 通过/);
  runtime.addRepair({ before: repaired, after: repairedAgain });
  assert.equal(findVisualRepairStage(runtime.getProject()), undefined);
  assert.equal(runtime.currentPlan().stages[1].status, "blocked");
});
