import assert from "node:assert/strict";
import test from "node:test";
import { createProject, createTask } from "../../src/domain/creationModel.ts";
import {
  createStageExecution,
  createStageOrchestrator,
} from "../../src/features/agent/index.ts";
import { stageGenerationParameters } from "../../src/domain/stageGenerationParameters.ts";
import { compileVisualPlanToStagePlan } from "../../src/domain/visualPlanCompiler.ts";
import { nextStageWorkItem } from "../../src/features/agent/orchestrator.ts";
import { normalizeStagePlan } from "../../src/domain/stagePlan.ts";
import { prepareVisualStagePlan } from "../../src/domain/visualPlanCompiler.ts";
import { assertVisualStageAdmission } from "../../src/features/agent/visualExecutionCoordinator.ts";

import {
  goal,
  model,
  step,
  timestamp,
  visualPlan,
} from "../support/kvisPlanFixture.ts";

test("the visual director cannot submit or resume a generation stage as its author", () => {
  const project = createProject({
    prompt: goal,
    model,
    kind: "image",
    attachments: [],
  });
  const input = visualPlan([step("generate", "generate", "visual_director")]);
  input.projectId = project.id;
  const orchestrator = createStageOrchestrator({
    getProject: () => project,
    commit: () => assert.fail("should reject the proposed plan"),
  });
  assert.throws(
    () => orchestrator.proposeVisualPlan(input, null),
    /须由视觉设计师/,
  );
  const stored = prepareVisualStagePlan(
    input,
    project.activeChatId!,
    timestamp,
  );
  assert.throws(
    () => assertVisualStageAdmission(stored, stored.stages[0]),
    /须由视觉设计师/,
  );
});

test("a specialist review cannot fall through to general review", () => {
  const input = visualPlan([
    {
      ...step("review", "review", "visual_reviewer"),
      skillId: "visual.product-consistency-check",
    },
  ]);
  const stored = prepareVisualStagePlan(input, "fixture-chat", timestamp);
  assert.throws(
    () => assertVisualStageAdmission(stored, stored.stages[0], true),
    /visual.product-consistency-check 尚未接入专用能力/,
  );
});

test("restored work cannot bypass the adapter required by its visual proposal", () => {
  const input = visualPlan([step("generate", "generate", "visual_designer")]);
  const stored = prepareVisualStagePlan(input, "fixture-chat", timestamp);
  const raw = JSON.parse(JSON.stringify(stored));
  raw.stages[0].workItems[0].visualStep.requiresAdapter = false;
  const restored = normalizeStagePlan(raw)!;

  assert.throws(
    () => assertVisualStageAdmission(restored, restored.stages[0]),
    /尚未接入专用能力/,
  );
});

test("restored visual work cannot substitute the operation of another stage", () => {
  const input = visualPlan([
    step("first", "generate", "visual_designer", [], "plan"),
    step("second", "generate", "visual_designer", ["first"], "plan"),
  ]);
  input.toolAndModelRouting.primaryControlStrategy = "text_to_image";
  const stored = prepareVisualStagePlan(input, "fixture-chat", timestamp);
  const raw = JSON.parse(JSON.stringify(stored));
  raw.stages[0].workItems[0].visualStep.id = "second";
  const restored = normalizeStagePlan(raw)!;

  assert.throws(
    () => assertVisualStageAdmission(restored, restored.stages[0]),
    /阶段与已审批的视觉方案不符/,
  );
});

test("ordinary stage order still preserves successful dependencies", () => {
  const plan = compileVisualPlanToStagePlan(
    visualPlan([
      step("analyze", "analyze", "visual_director"),
      step("generate", "generate", "visual_designer", ["analyze"]),
    ]),
    timestamp,
  );
  assert.equal(nextStageWorkItem(plan, 0, ["analyze"])?.id, "analyze");
  assert.equal(nextStageWorkItem(plan, 1, ["generate"]), undefined);
});

test("a valid DAG does not put prerequisite generation after a blocked analysis", () => {
  const input = visualPlan([
    step("refine", "analyze", "visual_director", ["generate"]),
    step("generate", "generate", "visual_designer"),
  ]);
  const plan = compileVisualPlanToStagePlan(input, timestamp);
  const first = plan.stages[0];
  assert.equal(
    nextStageWorkItem(
      plan,
      first.index,
      first.workItems.map((work) => work.id),
    )?.id,
    "generate",
  );
});

test("explicit step approval is preserved even when the general budget needs no confirmation", () => {
  const input = visualPlan([
    step("generate", "generate", "visual_designer", [], "plan"),
  ]);
  const plan = compileVisualPlanToStagePlan(input, timestamp);
  assert.equal(
    plan.stages.find((stage) =>
      stage.workItems.some((work) => work.id === "generate"),
    )?.approvalGate,
    "plan",
  );
});

test("a caller-supplied time anchors all planned timestamps", () => {
  const input = visualPlan([step("generate", "generate", "visual_designer")]);
  const plan = compileVisualPlanToStagePlan(input, timestamp);
  assert.equal(plan.createdAt, timestamp);
  assert.equal(plan.updatedAt, timestamp);
  assert.equal(plan.stages[0].createdAt, timestamp);
  assert.equal(plan.stages[0].workItems[0].createdAt, timestamp);
});

test("compiled work items satisfy the production stage parameter parser", () => {
  const input = visualPlan([
    step("analyze", "analyze", "visual_director"),
    step("generate", "generate", "visual_designer", ["analyze"]),
  ]);
  const tasks = compileVisualPlanToStagePlan(input, timestamp).stages.flatMap(
    (stage) => stage.workItems,
  );
  assert.equal(stageGenerationParameters(tasks[0]).count, "1");
  assert.equal(stageGenerationParameters(tasks[1]).imageSize, "1024x1024");
});

test("two step gates do not overwrite one another", () => {
  const input = visualPlan([
    step("generate", "generate", "visual_designer", [], "result"),
    step("edit", "edit", "visual_designer", ["generate"], "plan"),
  ]);
  const plan = compileVisualPlanToStagePlan(input, timestamp);
  assert.deepEqual(
    plan.stages.map((stage) => [
      stage.approvalGate,
      stage.workItems.map((work) => work.id),
    ]),
    [
      ["result", ["generate"]],
      ["plan", ["edit"]],
    ],
  );
});

test("a 16-image plan uses existing bounded tasks and gates all outputs", () => {
  const plan = visualPlan([
    step("construct", "generate", "visual_designer"),
    step("construct:kvis-batch-2", "review", "visual_reviewer", ["construct"]),
  ]);
  plan.outputSpec.count = 16;
  plan.collaborationMode = "direct";
  const stages = compileVisualPlanToStagePlan(plan, timestamp).stages;
  const [generation, review] = stages;
  assert.equal(generation.approvalGate, "plan");
  assert.deepEqual(
    generation.workItems.map((work) => stageGenerationParameters(work).count),
    ["10", "6"],
  );
  const chunkIds = generation.workItems.map((work) => work.id);
  assert.equal(new Set([...chunkIds, review.workItems[0].id]).size, 3);
  assert.deepEqual(review.workItems[0].dependencies, chunkIds);
});

test("small and large sizes within the visual plan contract retain exact dimensions", () => {
  const plan = visualPlan([step("generate", "generate", "visual_designer")]);
  plan.outputSpec.width = 64;
  plan.outputSpec.height = 16384;
  plan.outputSpec.ratio = "1:256";
  const [stage] = compileVisualPlanToStagePlan(plan, timestamp).stages;
  assert.equal(
    stageGenerationParameters(stage.workItems[0]).imageSize,
    "64x16384",
  );
});

test("a saved plan retains the authored visual steps, including across split requests", () => {
  const input = visualPlan([
    step("generate", "generate", "visual_designer"),
    step("review", "review", "visual_reviewer", ["generate"]),
  ]);
  input.outputSpec.count = 16;
  const plan = compileVisualPlanToStagePlan(input, timestamp);
  const restored = normalizeStagePlan(JSON.parse(JSON.stringify(plan)));
  assert.deepEqual(
    restored?.stages.flatMap((stage) =>
      stage.workItems.map((work) => work.visualStep),
    ),
    [
      { id: "generate", kind: "generate", requiresAdapter: true },
      { id: "generate", kind: "generate", requiresAdapter: true },
      { id: "review", kind: "review", requiresAdapter: true },
    ],
  );
});

test("a visual proposal preserves its exact plan and chat and enters plan review in one snapshot", () => {
  const proposal = visualPlan([
    step("generate", "generate", "visual_designer"),
  ]);
  proposal.toolAndModelRouting.primaryControlStrategy = "text_to_image";
  proposal.budgetAndFallback.maxEstimatedCostUsd = 2;
  const pending = prepareVisualStagePlan(proposal, "active-chat", timestamp);
  const restored = normalizeStagePlan(JSON.parse(JSON.stringify(pending)));
  assert.deepEqual(
    restored?.visual,
    JSON.parse(JSON.stringify({ proposal, chatId: "active-chat" })),
  );
  assert.equal(restored?.stages[0].status, "plan_review");
  assert.equal(restored?.stages[0].approvalGate, "plan");
  assert.equal(
    restored?.stages[0].workItems[0].visualStep?.requiresAdapter,
    false,
  );
  assert.equal(
    normalizeStagePlan({ ...pending, projectId: "wrong-project" }),
    null,
  );
});

function visualStageRuntime(
  input: ReturnType<typeof visualPlan>,
  {
    managed = false,
    approveVisualBudget,
    archiveVisualGuide,
  }: Pick<
    Parameters<typeof createStageExecution>[0],
    "approveVisualBudget" | "archiveVisualGuide"
  > & {
    managed?: boolean;
  } = {},
) {
  let project = createProject({
    prompt: goal,
    model,
    kind: "image",
    attachments: [],
  });
  input.toolAndModelRouting.primaryControlStrategy = "text_to_image";
  input.projectId = project.id;
  const compiled = compileVisualPlanToStagePlan(input, timestamp);
  const getProject = () => project;
  const commit = (next: typeof project) => {
    project = next;
  };
  const orchestrator = createStageOrchestrator({ getProject, commit });
  const saved = managed
    ? orchestrator.proposeVisualPlan(input, null)
    : orchestrator.upsertPlan(compiled);
  let submitted = 0;
  const execution = createStageExecution({
    getProject,
    commit,
    orchestrator,
    approveVisualBudget,
    archiveVisualGuide,
    flush: async () => {},
    cancelTask: () => {},
    resolveConnection: () => "fixture-connection",
    async generate(node) {
      submitted++;
      assert.equal(node.parameters?.imageSize, "1024x1024");
      const task = {
        ...createTask(project),
        sourceItemId: node.id,
        status: "succeeded" as const,
      };
      commit({ ...project, tasks: [...project.tasks, task] });
      return { taskId: task.id };
    },
  });
  return {
    orchestrator,
    getProject,
    commit,
    projectId: project.id,
    run: execution.execute,
    cancel: execution.cancel,
    submitted: () => submitted,
    target: (stageIndex = 0) => ({
      planId: saved.id,
      stageIndex,
      expectedRevision: orchestrator.getPlan(saved.id)!.revision,
    }),
  };
}

test("visual budget decline writes no task, and take over prevents replay of the old plan", async () => {
  const input = visualPlan([step("generate", "generate", "visual_designer")]);
  let settle: ((accepted: boolean) => void) | undefined;
  const runtime = visualStageRuntime(input, {
    managed: true,
    approveVisualBudget: ({ proposal }, signal) => {
      assert.equal(proposal.planId, input.planId);
      assert.equal(signal.aborted, false);
      return new Promise((resolve) => {
        settle = resolve;
      });
    },
  });
  const first = runtime.target();
  const decision = { ...first, gate: "plan", decision: "approve" } as const;
  const cancelled = runtime.run(runtime.projectId, first, decision);
  settle!(false);
  await assert.rejects(cancelled, /未确认本阶段预算/);
  assert.deepEqual(runtime.target(), first);
  assert.equal(runtime.submitted(), 0);
  const inFlight = runtime.run(runtime.projectId, first, decision);
  runtime.cancel(runtime.projectId);
  settle!(true);
  await assert.rejects(inFlight, /abort/i);
  assert.equal(runtime.submitted(), 0);
  const current = runtime.target();
  assert(runtime.orchestrator.getPlan(current.planId)?.visual?.takenOverAt);
  await assert.rejects(runtime.run(runtime.projectId, current), /已交还人工/);
});

test("the mounted plan tool submits a VisualPlan without approving or dispatching it", () => {
  let project = createProject({
    prompt: goal,
    model,
    kind: "image",
    attachments: [],
  });
  const orchestrator = createStageOrchestrator({
    getProject: () => project,
    commit: (next) => {
      project = next;
    },
  });
  const propose = orchestrator
    .planTools()
    .find(({ name }) => name === "plan_patch_stage")!.invoke;
  const proposal = visualPlan([
    step("generate", "generate", "visual_designer"),
  ]);
  proposal.projectId = project.id;
  const request = {
    visualPlan: proposal,
    expectedRevision: null,
    idempotencyKey: "draft-1",
  };
  const result = propose(request);
  assert.equal(result.ok, true);
  const saved = project.stagePlans![0];
  assert.equal(saved.stages[0].status, "plan_review");
  assert.equal(saved.visual?.chatId, project.activeChatId);
  assert.equal(project.tasks.length, 0);
  const replay = propose({ ...request, expectedRevision: saved.revision });
  assert.equal(replay.ok, true);
  assert.equal(project.stagePlans![0], saved);
  assert.equal(
    propose({
      ...request,
      visualPlan: { ...proposal, projectId: "another-project" },
    }).ok,
    false,
  );
  assert.equal(project.stagePlans!.length, 1);
});

test("the existing stage executor dispatches a compiled image only after plan approval", async () => {
  const input = visualPlan([
    step("generate", "generate", "visual_designer", [], "plan"),
  ]);
  const runtime = visualStageRuntime(input);
  const { orchestrator, projectId, run, submitted } = runtime;
  const first = runtime.target();
  orchestrator.requestStageApproval(
    first.planId,
    0,
    "plan",
    first.expectedRevision,
  );
  const target = runtime.target();
  await assert.rejects(run(projectId, target), /请先批准当前阶段计划/);
  assert.equal(submitted(), 0);
  await run(projectId, target, {
    ...target,
    gate: "plan",
    decision: "approve",
  });
  assert.equal(submitted(), 1);
  assert.equal(
    orchestrator.getPlan(target.planId)?.stages[0].status,
    "result_review",
  );
});

test("visual stages remain queued until their preceding result is approved", async () => {
  const runtime = visualStageRuntime(
    visualPlan([
      step("first", "generate", "visual_designer", [], "result"),
      step("second", "generate", "visual_designer", ["first"]),
    ]),
  );
  const { orchestrator, projectId, run, submitted } = runtime;
  await run(projectId, runtime.target());
  const second = runtime.target(1);
  await assert.rejects(run(projectId, second), /前一阶段结果尚未通过审批/);
  assert.equal(submitted(), 1);
  assert.deepEqual(runtime.target(1), second);

  orchestrator.decideStage({
    ...runtime.target(),
    gate: "result",
    decision: "approve",
  });
  const approved = runtime.target(1);
  await assert.rejects(run(projectId, second), /计划已变化/);
  assert.deepEqual(runtime.target(1), approved);
  await run(projectId, approved);
  assert.equal(submitted(), 2);
});

test("the shared stage host never submits visual review as ordinary text generation", async () => {
  const { projectId, run, target, submitted } = visualStageRuntime(
    visualPlan([step("review", "review", "visual_reviewer")]),
  );
  const review = target();
  await assert.rejects(
    run(projectId, review),
    /视觉步骤 review 尚未接入专用能力/,
  );
  assert.equal(submitted(), 0);
  assert.deepEqual(target(), review);
});

function visualGuidePlan(selected = true) {
  const guide = {
    ...step("guide", "control_prep", "visual_designer", [], "plan"),
    skillId: "visual.svg-composition-control",
  };
  const input = visualPlan([
    guide,
    step("generate", "generate", "visual_designer", [guide.stepId]),
  ]);
  if (selected) input.toolAndModelRouting.selectedSkillIds.push(guide.skillId);
  return input;
}

test("an approved composition preparation stage archives its reference without a provider task", async () => {
  let guideCalls = 0;
  const runtime = visualStageRuntime(visualGuidePlan(), {
    managed: true,
    approveVisualBudget: async () =>
      assert.fail("local guide has no payable work"),
    async archiveVisualGuide(
      { planId, expectedRevision },
      signal,
      save,
    ): Promise<void> {
      const project = runtime.getProject();
      guideCalls++;
      assert.equal(signal.aborted, false);
      assert.equal(planId, "visual-plan");
      assert.equal(expectedRevision, project.stagePlans?.[0].revision);
      await save(project, {
        id: "reference-guide",
        kind: "image",
        title: "Guide",
        assetId: "asset-0123456789abcdef01234567",
        referenceOnly: true,
      });
    },
  });
  const target = runtime.target();
  await assert.rejects(
    runtime.run(runtime.projectId, target),
    /请先批准当前阶段计划/,
  );
  assert.equal(guideCalls, 0);
  await runtime.run(runtime.projectId, target, {
    ...target,
    gate: "plan",
    decision: "approve",
  });
  const project = runtime.getProject();
  const guide = project.stagePlans?.[0].stages[0];
  assert.equal(guideCalls, 1);
  assert.equal(runtime.submitted(), 0);
  assert.equal(project.tasks.length, 0);
  assert.equal(
    project.items.find((item) => item.id === "reference-guide")?.referenceOnly,
    true,
  );
  assert.equal(guide?.status, "result_review");
  assert.equal(guide?.workItems[0].status, "succeeded");
  assert.equal(guide?.workItems[0].assetId, "asset-0123456789abcdef01234567");
  await assert.rejects(
    runtime.run(runtime.projectId, runtime.target(1)),
    /前一阶段结果尚未通过审批/,
  );
  const rejected = runtime.orchestrator.decideStage({
    ...runtime.target(),
    gate: "result",
    decision: "reject",
    reworkItems: [{ id: "guide", prompt: "主体改为靠右" }],
  });
  assert.equal(rejected.stages[0].status, "blocked");
  assert.equal(
    runtime.getProject().items.find(({ id }) => id === "reference-guide")
      ?.assetId,
    guide?.workItems[0].assetId,
  );
  assert.throws(
    () => runtime.orchestrator.retryStage(target.planId, 0, rejected.revision),
    /提交新的视觉方案/,
  );
  await assert.rejects(
    runtime.run(runtime.projectId, runtime.target()),
    /请先批准当前阶段计划/,
  );
  assert.equal(guideCalls, 1);
});

test("a later composition step cannot run when its authored plan approval is absent", async () => {
  const input = visualGuidePlan();
  input.taskDependencies = [
    step("generate", "generate", "visual_designer"),
    {
      ...input.taskDependencies[0],
      dependsOn: ["generate"],
      requiresApprovalGate: undefined,
    },
  ];
  const runtime = visualStageRuntime(input, {
    managed: true,
    approveVisualBudget: async () => true,
    async archiveVisualGuide() {
      assert.fail("an ungated stage must never call the archive");
    },
  });
  const initial = runtime.target();
  await runtime.run(runtime.projectId, initial, {
    ...initial,
    gate: "plan",
    decision: "approve",
  });
  runtime.orchestrator.decideStage({
    ...runtime.target(),
    gate: "result",
    decision: "approve",
  });
  const target = runtime.target(1);
  await assert.rejects(
    runtime.run(runtime.projectId, target),
    /视觉步骤 guide 尚未接入专用能力/,
  );
  assert.deepEqual(runtime.target(1), target);
});

test("composition preparation requires a selected skill and an installed archive port", async () => {
  const missingPort = visualStageRuntime(visualGuidePlan(), { managed: true });
  const notSelected = visualStageRuntime(visualGuidePlan(false), {
    managed: true,
    async archiveVisualGuide() {
      assert.fail("a plan must select the guide skill");
    },
  });
  const ungated = visualGuidePlan();
  ungated.taskDependencies[0].requiresApprovalGate = undefined;
  const missingAuthoredGate = visualStageRuntime(ungated, {
    managed: true,
    async archiveVisualGuide() {
      assert.fail(
        "a compiled first-stage gate cannot replace authored approval",
      );
    },
  });
  for (const runtime of [missingPort, notSelected, missingAuthoredGate]) {
    const target = runtime.target();
    await assert.rejects(
      runtime.run(runtime.projectId, target, {
        ...target,
        gate: "plan",
        decision: "approve",
      }),
      /视觉步骤 guide 尚未接入专用能力/,
    );
    assert.deepEqual(runtime.target(), target);
    assert.equal(
      runtime
        .getProject()
        .items.some(
          ({ id }) => id === "reference-guide" || id === "stale-guide",
        ),
      false,
    );
  }
});

test("a composition archive finishing after a chat switch cannot write the stage or canvas", async () => {
  const runtime = visualStageRuntime(visualGuidePlan(), {
    managed: true,
    async archiveVisualGuide(_input, _signal, save): Promise<void> {
      const original = runtime.getProject();
      runtime.commit({ ...original, activeChatId: "different-chat" });
      await save(original, {
        id: "stale-guide",
        kind: "image",
        title: "Guide",
        assetId: "asset-0123456789abcdef01234567",
        referenceOnly: true,
      });
    },
  });
  const target = runtime.target();
  await assert.rejects(
    runtime.run(runtime.projectId, target, {
      ...target,
      gate: "plan",
      decision: "approve",
    }),
    /项目或聊天已切换/,
  );
  assert.equal(
    runtime
      .getProject()
      .items.some(({ id }) => id === "reference-guide" || id === "stale-guide"),
    false,
  );
  assert.deepEqual(runtime.target(), target);
});
