import assert from "node:assert/strict";
import test from "node:test";
import { createProject } from "../../src/domain/creationModel.ts";
import { prepareVisualStagePlan } from "../../src/domain/visualPlanCompiler.ts";
import { createStageOrchestrator } from "../../src/features/agent/index.ts";
import { requireUniqueProductFidelityEdit } from "../../src/features/agent/productFidelity.ts";
import { originalReviewTargets } from "../../src/features/agent/visualReviewTargets.ts";
import { productFidelityFixture } from "../support/kvisProductFidelityFixture.ts";

const source = "asset-aaaaaaaaaaaaaaaaaaaaaaaa";
const candidate = "asset-bbbbbbbbbbbbbbbbbbbbbbbb";
const now = 1795700200000;

function setup() {
  const world = productFidelityFixture(
    createProject({
      kind: "image",
      prompt: "编辑",
      model: "",
      attachments: [],
    }),
    source,
    candidate,
    now,
  );
  const plan = prepareVisualStagePlan(
    world.proposal,
    world.project.activeChatId!,
    now,
  );
  return { ...world, plan };
}

test("product-mask adoption rejects protected overlap and ambiguous or foreign results", () => {
  const { project, plan, task } = setup();
  assert.equal(
    requireUniqueProductFidelityEdit(project, plan).candidateAssetId,
    candidate,
  );
  const mask = structuredClone(task);
  mask.imageEdit.document.regions[0].runs = [[20, 20, 21]];
  Object.assign(mask.imageEdit.crop, { x: 20, y: 20, width: 1, height: 1 });
  const archivedProtection = structuredClone(task);
  archivedProtection.imageEdit.document.regions[0].runs = [[0, 49, 50]];
  Object.assign(archivedProtection.imageEdit.crop, { x: 49, width: 1 });
  for (const tasks of [
    [mask],
    [archivedProtection],
    [{ ...task, originChatId: "other-chat" }],
    [task, { ...task, id: "another" }],
  ]) {
    assert.throws(
      () => requireUniqueProductFidelityEdit({ ...project, tasks }, plan),
      /唯一一张/,
    );
  }
  const wrongSource = structuredClone(plan);
  wrongSource.visual!.proposal.preservedContent.sourceAssetId = candidate;
  assert.throws(
    () => requireUniqueProductFidelityEdit(project, wrongSource),
    /产品档案版本/,
  );
});

test("one stage commit retains the exact edit task and gives the independent reviewer its standard image and mask", () => {
  const { project, plan, task } = setup();
  let live = { ...project, stagePlans: [plan] };
  const orchestrator = createStageOrchestrator({
    getProject: () => live,
    commit: (next) => {
      live = next as typeof live;
    },
  });
  const command = {
    planId: plan.id,
    stageIndex: 0,
    expectedRevision: plan.revision,
    taskId: task.id,
    assetId: candidate,
    approvePlan: true,
  };
  assert.throws(
    () =>
      orchestrator.recordProductFidelityEdit(
        { ...command, assetId: source },
        live.id,
      ),
    /编辑结果已变化/,
  );
  assert.equal(live.stagePlans[0].revision, plan.revision);
  orchestrator.recordProductFidelityEdit(command, live.id);
  const saved = live.stagePlans[0];
  assert.equal(saved.stages[0].status, "result_review");
  const [target] = originalReviewTargets(
    live,
    saved,
    saved.stages[1].workItems[0],
  );
  assert.equal(target.sourceTaskId, task.id);
  assert.equal(target.productEdit?.sourceAssetId, source);
  assert.equal(target.productDigest?.selectedSku.colorName, "岩灰");
  assert.throws(
    () => orchestrator.recordProductFidelityEdit(command, live.id),
    /revision 已变化/,
  );
});
