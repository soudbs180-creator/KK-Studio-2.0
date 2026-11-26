import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_LOCAL_CONNECTION } from "../../src/domain/providerConnections.ts";
import { reviewVisualCandidate } from "../../src/features/agent/visualReviewer.ts";
import { step, visualPlan } from "../support/kvisPlanFixture.ts";

test("the independent reviewer keeps candidate and reference distinct and refuses a hard failure", async () => {
  const plan = visualPlan([step("review", "review", "visual_reviewer")]);
  const candidate = {
    id: "candidate",
    title: "candidate",
    description: "candidate",
    kind: "image" as const,
    assetId: "asset-aaaaaaaaaaaaaaaaaaaaaaaa",
  };
  const reference = {
    id: "reference",
    title: "original",
    description: "original",
    kind: "image" as const,
    assetId: "asset-bbbbbbbbbbbbbbbbbbbbbbbb",
  };
  plan.preservedContent.sourceAssetId = reference.assetId;
  const report = await reviewVisualCandidate({
    plan,
    candidate,
    references: [reference],
    connection: DEFAULT_LOCAL_CONNECTION,
    signal: new AbortController().signal,
    async analyze({ candidate: subject, references, prompt }) {
      assert.equal(subject.assetId, candidate.assetId);
      assert.deepEqual(
        references.map(({ assetId }) => assetId),
        [reference.assetId],
      );
      assert(prompt.includes("structure"));
      return {
        dimensions: { width: 1024, height: 1024 },
        reply: JSON.stringify({
          observations: [
            {
              category: "component_count_and_topology",
              status: "failed",
              confidence: 0.98,
              violatedRuleId: "structure",
              evidenceSummary: "主体缺少一个组件。",
              region: { x: 0.2, y: 0.2, width: 0.2, height: 0.2 },
            },
          ],
          softScores: [],
        }),
      };
    },
  });
  assert.equal(report.verdict, "needs_targeted_repair");
  assert.equal(report.candidateAssetId, candidate.assetId);
  assert(
    report.hardChecks.some(
      ({ status, region }) => status === "failed" && region?.x === 0.2,
    ),
  );
});
