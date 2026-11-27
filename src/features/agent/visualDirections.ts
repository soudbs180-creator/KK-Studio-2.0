import type { Stage, StagePlan } from "../../domain/stagePlan.ts";
import type { CreationProject } from "../creation/index.ts";
import {
  compareReferenceGrades,
  type ReferenceGrade,
} from "./referenceCritique.ts";

export function isDirectionReview(plan: StagePlan, stage: Stage) {
  const id = plan.visual?.proposal.directionComparison?.reviewStepId;
  return id !== undefined && stage.workItems.some((work) => work.id === id);
}

export function isDirectionFinish(plan: StagePlan, stage: Stage) {
  const id = plan.visual?.proposal.directionComparison?.finishStepId;
  return (
    id !== undefined &&
    stage.workItems.some(({ visualStep }) => visualStep?.id === id)
  );
}

export function visualDirectionRows(plan: StagePlan) {
  const visual = plan.visual;
  const comparison = visual?.proposal.directionComparison;
  if (!visual || !comparison) return [];
  const works = plan.stages.flatMap(({ workItems }) => workItems);
  const review = works.find(({ id }) => id === comparison.reviewStepId);
  const reports = new Map(
    visual.reviewReports?.map((report) => [report.reportId, report]),
  );
  return comparison.drafts
    .map((draft, index) => {
      const letter = ["A", "B", "C"][index];
      const title =
        visual.proposal.taskDependencies.find(
          ({ stepId }) => stepId === draft.stepId,
        )?.title ?? letter;
      const work = works.find(({ id }) => id === draft.stepId);
      const receipts = (review?.visualReviewReceipts ?? []).filter(
        (receipt) =>
          receipt.originalAssetId === work?.assetId &&
          receipt.sourceTaskId === work?.taskId,
      );
      const versions = receipts.flatMap((receipt) => {
        const report = reports.get(receipt.reportId);
        return report &&
          report.candidateAssetId === receipt.candidateAssetId &&
          report.verdict === receipt.verdict
          ? [report]
          : [];
      });
      const last = versions.at(-1);
      const report =
        last?.reportId === receipts.at(-1)?.reportId ? last : undefined;
      const grade: ReferenceGrade | undefined =
        report &&
        (report.hardChecks.some(({ status }) => status === "failed")
          ? "C"
          : report.verdict === "approved" && !report.requiresHumanJudgment
            ? "A"
            : "B");
      return {
        ...draft,
        index,
        letter,
        title,
        assetId: report?.candidateAssetId ?? work?.assetId,
        grade,
        report,
        versions,
      };
    })
    .sort(
      (a, b) =>
        compareReferenceGrades(a.grade ?? "C", b.grade ?? "C") ||
        (a.grade === "A" && b.grade === "A"
          ? b.report!.overallSoftScore - a.report!.overallSoftScore
          : 0) ||
        a.index - b.index,
    );
}

export function getDirectionFinishSource(
  project: CreationProject,
  plan: StagePlan,
  stage: Stage,
) {
  if (!isDirectionFinish(plan, stage)) return undefined;
  const selected = plan.visual?.directionSelection;
  const direction = visualDirectionRows(plan).find(
    ({ stepId, report, grade }) =>
      stepId === selected?.draftStepId &&
      report?.reportId === selected?.reportId &&
      grade === "A",
  );
  if (!selected || !direction) throw new Error("请先选定一个通过审核的方向。");
  const node = project.items.find(
    (item) =>
      item.kind === "image" &&
      item.assetId === selected.candidateAssetId &&
      item.referenceSlot !== "Mask",
  );
  if (!node)
    throw new Error("所选方向的归档图已不在当前画布，请恢复原件后再继续。");
  return { node, direction };
}
