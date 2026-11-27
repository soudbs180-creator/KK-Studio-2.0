import type { CreationProject } from "./creationTypes.ts";
import type { VisualDnaProfile } from "../../packages/creation-contracts/index.ts";
import {
  evaluateCandidateAgainstBenchmark,
  extractEvolutionCandidates,
  type VisualFeedbackSignal,
} from "./visualEvolution.ts";

export function approvedVisualRuleSamples(project?: CreationProject) {
  if (!project) return [];
  return (project.stagePlans ?? []).flatMap((plan) => {
    const visual = plan.visual;
    const final = plan.stages.at(-1);
    if (
      !visual ||
      final?.approvalGate !== "result" ||
      final.status !== "done" ||
      plan.stages.some((stage) => stage.status !== "done")
    )
      return [];
    return final.workItems
      .flatMap((work) => work.visualReviewReceipts ?? [])
      .filter(
        (receipt) =>
          receipt.verdict === "approved" &&
          visual.reviewReports?.some(
            (report) =>
              report.reportId === receipt.reportId &&
              report.verdict === "approved" &&
              report.candidateAssetId === receipt.candidateAssetId,
          ),
      )
      .map((receipt) => ({
        reportId: receipt.reportId,
        planId: plan.id,
        title: plan.title,
        assetId: receipt.candidateAssetId,
        approvedAt: final.updatedAt,
        productIds: visual.proposal.assetBindings.products.map(
          ({ productId }) => productId,
        ),
      }));
  });
}

export function prepareWhitespacePromotion(
  profile: VisualDnaProfile,
  project: CreationProject,
  input: {
    reportId: string;
    scope: "project" | "product" | "user_global";
    productId?: string;
    minimum: number;
    measured: number;
  },
) {
  const { reportId, scope, productId, minimum, measured } = input;
  const evidence = approvedVisualRuleSamples(project).find(
    (item) => item.reportId === reportId,
  );
  if (!evidence) throw new Error("请先选一份已通过独立审核并验收的作品。");
  if (
    scope === "product" &&
    (!productId || !evidence.productIds.includes(productId))
  )
    throw new Error("所选作品没有绑定这个产品。");
  if (
    !Number.isInteger(minimum) ||
    minimum < 1 ||
    minimum > 100 ||
    !Number.isInteger(measured) ||
    measured < 0 ||
    measured > 100
  )
    throw new Error("请输入有效的留白百分比。");
  const signal: VisualFeedbackSignal = {
    signalId: evidence.reportId,
    taskId: evidence.planId,
    kind: "explicit_correction",
    projectId: project.id,
    productId,
    proposedScope: scope,
    proposedScopeTargetId:
      scope === "product"
        ? productId
        : scope === "project"
          ? project.id
          : undefined,
    category: "composition_whitespace_ratio",
    observation: `画面保留至少 ${minimum}% 安全留白。`,
    parameters: { minSafeWhitespaceRatio: minimum / 100 },
    explicitDurableIntent: true,
    isProductSpecificStructure: false,
    createdAt: new Date().toISOString(),
  };
  const [candidate] = extractEvolutionCandidates([signal], profile);
  const benchmark = {
    sampleId: evidence.reportId,
    assetId: evidence.assetId,
    expectedVerdict: "approved" as const,
    whitespaceRatio: measured / 100,
  };
  return {
    candidate,
    evidence,
    benchmark,
    evaluation: evaluateCandidateAgainstBenchmark(candidate, [benchmark]),
    approval: {
      approvedBy: "user" as const,
      expectedRevision: profile.revision,
      supportingSignals: [signal],
      benchmarkSamples: [benchmark],
      replaceConflictRuleIds: candidate.conflictsWithRuleIds,
    },
  };
}
