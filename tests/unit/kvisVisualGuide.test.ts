import assert from "node:assert/strict";
import test from "node:test";
import { archiveVisualGuide } from "../../src/app/appVisualGuide.ts";
import { createProject } from "../../src/domain/creationModel.ts";
import { prepareVisualStagePlan } from "../../src/domain/visualPlanCompiler.ts";
import {
  goal,
  model,
  step,
  timestamp,
  visualPlan,
} from "../support/kvisPlanFixture.ts";

function setup() {
  const project = createProject({
    prompt: goal,
    model,
    kind: "image",
    attachments: [],
  });
  const proposal = visualPlan([
    step("generate", "generate", "visual_designer"),
  ]);
  proposal.projectId = project.id;
  proposal.toolAndModelRouting.selectedSkillIds.push(
    "visual.svg-composition-control",
  );
  const plan = prepareVisualStagePlan(
    proposal,
    project.activeChatId!,
    timestamp,
  );
  project.stagePlans = [plan];
  return {
    project,
    input: { planId: plan.id, expectedRevision: plan.revision },
    signal: new AbortController().signal,
  };
}

test("a guide in a different chat cannot reach the local compiler", async () => {
  const { project, input, signal } = setup();
  project.activeChatId = "different-chat";
  await assert.rejects(
    archiveVisualGuide(input, {
      getProject: () => project,
      isWritable: () => true,
      compile: async () =>
        assert.fail("must not compile a foreign chat's plan"),
      save: async () => assert.fail("must not write"),
      signal,
    }),
    /方案不在当前对话/,
  );
});

test("changing chat while compiling prevents rasterization and saving", async () => {
  const { project, input, signal } = setup();
  let current = project;
  await assert.rejects(
    archiveVisualGuide(input, {
      getProject: () => current,
      isWritable: () => true,
      async compile() {
        current = { ...project, activeChatId: "different-chat" };
        return "";
      },
      save: async () => assert.fail("must not write"),
      signal,
    }),
    /画布对话已切换/,
  );
});
