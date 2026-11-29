import assert from "node:assert/strict";
import test from "node:test";
import { visualDnaProfileSchema } from "../../packages/creation-contracts/index.ts";
import {
  applyApprovedEvolutionCandidate,
  evaluateCandidateAgainstBenchmark,
  extractEvolutionCandidates,
  type VisualFeedbackSignal,
  type VisualBenchmarkSample,
  rollbackVisualDnaProfile,
} from "../../src/domain/visualEvolution.ts";

const now = "2026-11-26T13:00:00.000Z";
const profile = () =>
  visualDnaProfileSchema.parse({
    schemaVersion: 1,
    revision: 1,
    updatedAt: now,
    rules: [],
  });
const approved = {
  sampleId: "sample-ok",
  assetId: "asset-000000000000000000000002",
  expectedVerdict: "approved",
  whitespaceRatio: 0.5,
  hasBurnedInCopy: false,
  lensMm: 85,
} satisfies VisualBenchmarkSample;
const feedback = (
  overrides: Partial<VisualFeedbackSignal> = {},
): VisualFeedbackSignal => ({
  signalId: "signal-a",
  kind: "explicit_correction",
  taskId: "task-a",
  projectId: "project-a",
  productId: "sku-a",
  proposedScope: "product",
  proposedScopeTargetId: "sku-a",
  category: "composition_whitespace_ratio",
  observation: "本品主图保留约三分之一留白",
  parameters: { minSafeWhitespaceRatio: 0.35 },
  explicitDurableIntent: true,
  isProductSpecificStructure: false,
  createdAt: now,
  ...overrides,
});
function fixture() {
  const current = profile();
  const signal = feedback();
  const [candidate] = extractEvolutionCandidates([signal], current);
  assert.equal(candidate.status, "ready_for_approval");
  return {
    current,
    candidate,
    approval: {
      approvedBy: "user" as const,
      expectedRevision: 1,
      supportingSignals: [signal],
      benchmarkSamples: [approved],
      nowIso: now,
    },
  };
}

test("an empty or rejected-only benchmark does not establish promotion evidence", () => {
  const { candidate } = fixture();
  assert.equal(evaluateCandidateAgainstBenchmark(candidate, []).passed, false);
  assert.equal(
    evaluateCandidateAgainstBenchmark(candidate, [
      { ...approved, expectedVerdict: "rejected" },
    ]).passed,
    false,
  );
});

test("applying a rule replays the benchmark instead of trusting a ready flag", () => {
  const { current, candidate, approval } = fixture();
  assert.throws(
    () =>
      applyApprovedEvolutionCandidate(current, candidate, {
        ...approval,
        benchmarkSamples: [{ ...approved, whitespaceRatio: 0.1 }],
      }),
    /BENCHMARK/,
  );
});

test("an edited candidate cannot borrow valid feedback for different settings", () => {
  const { current, candidate, approval } = fixture();
  assert.throws(
    () =>
      applyApprovedEvolutionCandidate(
        current,
        {
          ...candidate,
          parameters: { minSafeWhitespaceRatio: 0.1 },
        },
        approval,
      ),
    /EVIDENCE/,
  );
});

test("targeted feedback cannot promote a preference into a different product", () => {
  const [candidate] = extractEvolutionCandidates(
    [feedback({ proposedScopeTargetId: "sku-b" })],
    profile(),
  );
  assert.equal(candidate.status, "blocked_scope_violation");
});

test("even explicit feedback cannot authorize burning brand copy into pixels", () => {
  const [candidate] = extractEvolutionCandidates(
    [
      feedback({
        observation: "自动把活动文案加入背景",
        parameters: { burnInBrandCopyProhibited: false },
      }),
    ],
    profile(),
  );
  assert.equal(candidate.status, "blocked_scope_violation");
});

test("stale approval and fabricated conflict rule identifiers fail before writing", () => {
  const { current, candidate, approval } = fixture();
  assert.throws(
    () =>
      applyApprovedEvolutionCandidate(current, candidate, {
        ...approval,
        expectedRevision: 0,
      }),
    /REVISION/,
  );
  assert.throws(
    () =>
      applyApprovedEvolutionCandidate(
        current,
        {
          ...candidate,
          conflictsWithRuleIds: ["different-scope"],
        },
        approval,
      ),
    /CONFLICT/,
  );
  assert.equal(current.revision, 1);
  assert.deepEqual(current.rules, []);
});

test("authorized policy cannot promote without an explicit opt-in", () => {
  const { current, candidate, approval } = fixture();
  assert.throws(
    () =>
      applyApprovedEvolutionCandidate(current, candidate, {
        ...approval,
        approvedBy: "authorized_policy",
      }),
    /POLICY/,
  );
});

test("different structured parameters are not pooled as the same observation", () => {
  const items = [0.1, 0.2, 0.3].map((ratio, i) =>
    feedback({
      signalId: "signal-" + i,
      taskId: "task-" + i,
      proposedScope: "user_global",
      proposedScopeTargetId: undefined,
      kind: "favorited",
      explicitDurableIntent: false,
      parameters: { minSafeWhitespaceRatio: ratio },
    }),
  );
  assert(
    extractEvolutionCandidates(items, profile()).every(
      (x) => x.status === "observing_insufficient_evidence",
    ),
  );
});

test("the approved candidate is versioned and can roll back to saved rules", () => {
  const { current, candidate, approval } = fixture();
  const next = applyApprovedEvolutionCandidate(current, candidate, approval);
  assert.equal(next.revision, 2);
  assert.equal(next.rules[0].source, "feedback_evolved");
  assert.deepEqual(next.rules[0].sourceRefs, ["signal-a"]);
  assert.equal(next.rules[0].scopeTargetId, "sku-a");
  const rolledBack = rollbackVisualDnaProfile(next, 1, now);
  assert.equal(rolledBack.revision, 3);
  assert.deepEqual(rolledBack.rules, current.rules);
});
