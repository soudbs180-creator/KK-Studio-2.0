import type { VisualDnaProfile } from "../../packages/creation-contracts/index.ts";
import type { CreationProject } from "./creationTypes.ts";
import type { WhitespaceMeasurement } from "./measureVisualWhitespace.ts";
import { resolveEffectiveVisualDnaRules } from "./visualContextAssembler.ts";
import {
  evaluateCandidateAgainstBenchmark,
  extractEvolutionCandidates,
  type VisualEvolutionApproval,
  type VisualFeedbackSignal,
} from "./visualEvolution.ts";
import { approvedVisualRuleSamples } from "./visualRuleEvidence.ts";

export function recentVisualAcceptanceSamples(
  project: CreationProject,
  profile: VisualDnaProfile,
) {
  const used = new Set(
    [profile.rules, ...profile.history.map(({ rules }) => rules)]
      .flat()
      .filter(
        ({ scope, scopeTargetId, category, source }) =>
          scope === "project" &&
          scopeTargetId === project.id &&
          category === "composition_whitespace_ratio" &&
          source === "feedback_evolved",
      )
      .flatMap(({ sourceRefs }) => sourceRefs),
  );
  const plans = new Map<string, number>();
  const originals = new Set<string>();
  return approvedVisualRuleSamples(project)
    .sort(
      (left, right) =>
        right.approvedAt - left.approvedAt ||
        left.reportId.localeCompare(right.reportId),
    )
    .filter(({ planId, assetId, reportId }) => {
      const count = plans.get(planId) ?? 0;
      if (used.has(reportId) || count >= 3 || originals.has(assetId))
        return false;
      plans.set(planId, count + 1);
      originals.add(assetId);
      return true;
    })
    .slice(0, 8);
}

export type VisualAcceptanceSample = ReturnType<
  typeof recentVisualAcceptanceSamples
>[number];
export type MeasuredVisualAcceptance = VisualAcceptanceSample & {
  measurement: WhitespaceMeasurement;
};

export function proposeVisualAcceptanceCandidate(
  projectId: string,
  profile: VisualDnaProfile,
  samples: readonly MeasuredVisualAcceptance[],
) {
  const measured = samples.flatMap((sample) =>
    sample.measurement.status === "measured"
      ? [{ ...sample, ratio: sample.measurement.ratio }]
      : [],
  );
  if (!measured.length) return undefined;
  const minimum =
    Math.floor(Math.min(0.5, ...measured.map(({ ratio }) => ratio)) * 20) / 20;
  const effective =
    resolveEffectiveVisualDnaRules(profile, { projectId }).find(
      ({ parameters }) => parameters?.minSafeWhitespaceRatio !== undefined,
    )?.parameters?.minSafeWhitespaceRatio ?? 0;
  if (minimum <= effective) return undefined;
  const supportingSignals: VisualFeedbackSignal[] = measured.map((sample) => ({
    signalId: sample.reportId,
    taskId: sample.planId,
    projectId,
    assetId: sample.assetId,
    kind: "accepted_delivery",
    category: "composition_whitespace_ratio",
    proposedScope: "project",
    proposedScopeTargetId: projectId,
    observation: `画面保留至少 ${Math.round(minimum * 100)}% 安全留白。`,
    parameters: { minSafeWhitespaceRatio: minimum },
    explicitDurableIntent: false,
    isProductSpecificStructure: false,
    createdAt: new Date(sample.approvedAt).toISOString(),
  }));
  const [candidate] = extractEvolutionCandidates(supportingSignals, profile);
  const approval: VisualEvolutionApproval = {
    approvedBy: "user",
    expectedRevision: profile.revision,
    supportingSignals,
    benchmarkSamples: measured.map(({ reportId, assetId, ratio }) => ({
      sampleId: reportId,
      assetId,
      expectedVerdict: "approved",
      whitespaceRatio: ratio,
    })),
    replaceConflictRuleIds: candidate.conflictsWithRuleIds,
  };
  return {
    candidate,
    approval,
    evaluation: evaluateCandidateAgainstBenchmark(
      candidate,
      approval.benchmarkSamples,
    ),
  };
}
