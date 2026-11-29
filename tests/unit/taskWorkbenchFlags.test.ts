import assert from "node:assert/strict";
import test from "node:test";
import { featureFlagEnvKey } from "../../src/app/featureFlags.ts";
import {
  resolveWorkbenchTab,
  visibleReviewAgents,
  visibleWorkbenchTabs,
} from "../../src/components/TaskWorkbenchVisibility.ts";

test("workbench tabs show Planner by default and hide Export until enabled", () => {
  assert.deepEqual(visibleWorkbenchTabs({}), [
    "queue",
    "prompt",
    "generate",
    "review",
    "plan",
  ]);
  assert.equal(resolveWorkbenchTab("plan", {}), "plan");
  assert.equal(resolveWorkbenchTab("export", {}), "queue");
  assert.equal(resolveWorkbenchTab("review", {}), "review");
});

test("KK_FF can disable Planner or enable Export tabs", () => {
  const env = {
    [featureFlagEnvKey("taskWorkbenchExport")]: "1",
    [featureFlagEnvKey("taskWorkbenchPlanner")]: "1",
  };
  assert.deepEqual(visibleWorkbenchTabs(env), [
    "queue",
    "prompt",
    "generate",
    "review",
    "export",
    "plan",
  ]);
  assert.equal(resolveWorkbenchTab("plan", env), "plan");
  assert.equal(resolveWorkbenchTab("export", env), "export");
  assert.equal(
    resolveWorkbenchTab("plan", {
      [featureFlagEnvKey("taskWorkbenchPlanner")]: "0",
    }),
    "queue",
  );
});

test("review agents show Planner by default and hide Compositor until Export enabled", () => {
  const labels = visibleReviewAgents({}).map(([label]) => label);
  assert.equal(labels[0], "Planner");
  assert.ok(!labels.includes("Compositor / Exporter"));
  assert.ok(labels.includes("Generation Worker"));
  assert.ok(labels.includes("Reviewer"));
});

test("KK_FF can restore Planner/Compositor agent cards", () => {
  const env = {
    [featureFlagEnvKey("taskWorkbenchPlanner")]: "true",
    [featureFlagEnvKey("taskWorkbenchExport")]: "on",
  };
  const labels = visibleReviewAgents(env).map(([label]) => label);
  assert.equal(labels[0], "Planner");
  assert.equal(labels.at(-1), "Compositor / Exporter");
});
