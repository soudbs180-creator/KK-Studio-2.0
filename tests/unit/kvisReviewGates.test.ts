import assert from "node:assert/strict";
import test from "node:test";
import {
  type VisualReviewEvaluationInput,
  evaluateVisualReview,
  verifyUnmaskedPixelsUnchanged,
} from "../../src/domain/visualReviewEngine.ts";
import { visualPlan, step } from "../support/kvisPlanFixture.ts";

type Observation = NonNullable<
  VisualReviewEvaluationInput["visionObservations"]
>[number];
const candidateAssetId = "asset-000000000000000000000001";
const observation = (
  category: Observation["category"],
  violatedRuleId?: string,
): Observation => ({
  category,
  violatedRuleId,
  status: "passed",
  confidence: 0.99,
  evidenceSummary: "观测到此项已满足",
});
const soft = { score: 0.95, confidence: 0.95, rationale: "实测评分" };
const measuredScores = {
  composition_and_whitespace: soft,
  material_and_lighting_realism: soft,
  brand_style_consistency: soft,
  visual_dna_alignment: soft,
};

function audit(overrides: Partial<VisualReviewEvaluationInput> = {}) {
  const plan = visualPlan([step("review", "review", "visual_reviewer")]);
  return evaluateVisualReview({
    reportId: "fixture-review",
    reviewedAt: "2026-11-26T13:00:00Z",
    plan,
    candidateAssetId,
    softScoreInputs: measuredScores,
    ...overrides,
  });
}

test("an unrelated observation cannot satisfy a required product structure check", () => {
  const report = audit({
    visionObservations: [observation("requirement_fulfillment")],
  });
  assert.equal(report.verdict, "requires_human_review");
  assert(
    report.hardChecks.some(
      (f) => f.status === "unverified" && f.violatedRuleId === "structure",
    ),
  );
});

test("an observation for a different rule in the same category cannot approve the plan rule", () => {
  const report = audit({
    visionObservations: [
      observation("component_count_and_topology", "different-rule"),
    ],
  });
  assert.equal(report.verdict, "requires_human_review");
});

test("missing or low-confidence soft evidence cannot supply an approval score", () => {
  for (const softScoreInputs of [
    {},
    {
      ...measuredScores,
      composition_and_whitespace: { ...soft, confidence: 0.1 },
    },
  ]) {
    const report = audit({
      visionObservations: [
        observation("component_count_and_topology", "structure"),
      ],
      softScoreInputs,
    });
    assert.equal(report.verdict, "requires_human_review");
    assert(report.softScores.some((value) => value.status === "unverified"));
  }
});

test("a hard failure still vetoes a strong aesthetic score", () => {
  const report = audit({
    visionObservations: [
      {
        ...observation("component_count_and_topology", "structure"),
        status: "failed",
      },
    ],
  });
  assert.equal(report.verdict, "needs_targeted_repair");
  assert(!report.requiresHumanJudgment);
});

test("a zero-difference rule rejects a nonzero channel change hidden by tolerance", () => {
  const plan = visualPlan([step("review", "review", "visual_reviewer")]);
  plan.reviewStandards.requireUnmaskedPixelZeroDiff = true;
  const pixelPreservation = verifyUnmaskedPixelsUnchanged({
    originalRgba: new Uint8ClampedArray([0, 0, 0, 255]),
    editedRgba: new Uint8ClampedArray([1, 0, 0, 255]),
    maskAlpha: new Uint8Array([0]),
    width: 1,
    height: 1,
    tolerancePerChannel: 2,
  });
  assert.equal(pixelPreservation.maxChannelDelta, 1);
  const report = audit({
    plan,
    pixelPreservation,
    visionObservations: [
      observation("component_count_and_topology", "structure"),
    ],
  });
  assert.equal(report.verdict, "needs_targeted_repair");
  assert(
    report.hardChecks.some(
      (f) =>
        f.category === "unmasked_content_preservation" && f.status === "failed",
    ),
  );
});

test("full reliable evidence may approve", () => {
  const report = audit({
    visionObservations: [
      observation("component_count_and_topology", "structure"),
    ],
  });
  assert.equal(report.verdict, "approved");
  assert.equal(report.requiresHumanJudgment, false);
  assert.equal(report.overallSoftScore, 0.95);
});
