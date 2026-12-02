import assert from "node:assert/strict";
import test from "node:test";
import {
  createInitialVisualDnaProfile,
  type VisualDnaRule,
} from "../../packages/creation-contracts/index.ts";
import {
  assembleOnDemandVisualContext,
  resolveEffectiveVisualDnaRules,
} from "../../src/domain/visualContextAssembler.ts";

test("visual context keeps transient and cross-project rules outside the current task", () => {
  const profile = createInitialVisualDnaProfile();
  const template = profile.rules.find((rule) => rule.scope === "user_global")!;
  const rule = (
    id: string,
    scope: VisualDnaRule["scope"],
    scopeTargetId?: string,
  ) => ({ ...template, id, scope, scopeTargetId });
  profile.rules.push(
    rule("historical-task", "task_ephemeral", "current-task"),
    rule("other-project", "project", "project-b"),
    rule("current-project", "project", "project-a"),
  );
  const result = resolveEffectiveVisualDnaRules(profile, {
    projectId: "project-a",
    taskId: "current-task",
    ephemeralRules: [
      rule("foreign-task", "task_ephemeral", "old-task"),
      rule("inline-task", "task_ephemeral"),
      rule("matching-task", "task_ephemeral", "current-task"),
      rule("spoofed-brand", "brand", "my-brand"),
      rule("sys.brand-copy-editable-layer", "task_ephemeral"),
    ],
    brandId: "my-brand",
  });
  const ids = result.map(({ id }) => id);
  assert.deepEqual(
    result
      .filter(({ id }) => id === "sys.brand-copy-editable-layer")
      .map(({ scope }) => scope),
    ["system_safety"],
  );
  assert.deepEqual(
    ids.filter((id) =>
      ["inline-task", "matching-task", "current-project"].includes(id),
    ),
    ["inline-task", "matching-task", "current-project"],
  );
  for (const id of [
    "historical-task",
    "other-project",
    "foreign-task",
    "spoofed-brand",
  ])
    assert(!ids.includes(id), id);
});

test("built-in safety survives relevance filters and remains intact under a tiny context budget", () => {
  const profile = createInitialVisualDnaProfile();
  const safety = profile.rules.find((rule) => rule.scope === "system_safety")!;
  const result = assembleOnDemandVisualContext(profile, {
    categories: ["prompt_writing_style"],
    minConfidence: 1,
    maxSummaryChars: 1,
  });
  assert.deepEqual(
    result.appliedRules.map((rule) => rule.id),
    [safety.id],
  );
  assert(result.compactDnaBlock.includes(safety.statement));
  assert(!result.compactDnaBlock.includes("user_global"));
});
