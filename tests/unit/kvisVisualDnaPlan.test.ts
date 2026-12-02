import assert from "node:assert/strict";
import test from "node:test";
import { createInitialVisualDnaProfile } from "../../packages/creation-contracts/index.ts";
import { createProject } from "../../src/domain/creationModel.ts";
import { bindVisualDnaToPlan } from "../../src/domain/visualPlanDna.ts";
import { compileVisualPlanPrompt } from "../../src/domain/visualPlanCompiler.ts";
import { step, visualPlan } from "../support/kvisPlanFixture.ts";

test("scoped DNA changes only new plans in the matching project and binds the rule version", () => {
  const create = () =>
    createProject({
      kind: "image",
      prompt: "新试稿",
      model: "",
      attachments: [],
    });
  const first = create();
  const another = create();
  const profile = createInitialVisualDnaProfile();
  const base = profile.rules.find(
    (rule) => rule.id === "seed.composition-clean-whitespace",
  )!;
  const scoped = {
    ...base,
    id: "project-whitespace",
    title: "当前项目留白",
    statement: "保留至少四成留白。",
    scope: "project" as const,
    scopeTargetId: first.id,
    parameters: { minSafeWhitespaceRatio: 0.4 },
    version: 2,
  };
  const input = {
    ...visualPlan([step("draft", "generate", "visual_designer")]),
    projectId: first.id,
  };
  const applied = bindVisualDnaToPlan(
    input,
    { ...profile, rules: [...profile.rules, scoped] },
    first,
  );
  assert.match(compileVisualPlanPrompt(applied).positivePrompt, /至少 40%/);
  assert(
    applied.assetBindings.appliedDnaRuleRefs.some(
      ({ ruleId, version }) => ruleId === scoped.id && version === 2,
    ),
  );
  const outside = bindVisualDnaToPlan(
    { ...input, projectId: another.id },
    { ...profile, rules: [...profile.rules, scoped] },
    another,
  );
  const restored = bindVisualDnaToPlan(input, profile, first);
  assert.equal(outside.compositionAndWhitespace.minWhitespaceRatio, 0.25);
  assert.equal(restored.compositionAndWhitespace.minWhitespaceRatio, 0.25);
  assert(
    !outside.assetBindings.appliedDnaRuleRefs.some(
      ({ ruleId }) => ruleId === scoped.id,
    ),
  );
  assert(
    !restored.assetBindings.appliedDnaRuleRefs.some(
      ({ ruleId }) => ruleId === scoped.id,
    ),
  );
  assert.equal(applied.compositionAndWhitespace.minWhitespaceRatio, 0.4);
});
