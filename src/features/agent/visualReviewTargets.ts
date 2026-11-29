import type { CreationTask } from "../../domain/creationTypes.ts";
import { extractProductIdentityDigest } from "../../../packages/creation-contracts/index.ts";
import { rectangleMask, subtractRuns } from "../../domain/imageEditMask.ts";
import type {
  StagePlan,
  StageVisualReviewReceipt,
  StageWorkItem,
} from "../../domain/stagePlan.ts";
import type { CreationProject } from "../creation/index.ts";
import {
  isProductFidelityPlan,
  productFidelityEdit,
} from "./productFidelity.ts";

export interface VisualReviewTarget {
  originalAssetId: string;
  candidateAssetId: string;
  sourceTaskId: string;
  repairTask?: CreationTask;
  productEdit?: NonNullable<CreationTask["imageEdit"]>;
  productDigest?: ReturnType<typeof extractProductIdentityDigest>;
}

function imageOutputs(task: CreationTask) {
  return (task.outputs ?? []).flatMap(({ status, assetId }) =>
    status === "succeeded" && assetId ? [assetId] : [],
  );
}

export function originalReviewTargets(
  project: CreationProject,
  plan: StagePlan,
  work: StageWorkItem,
): VisualReviewTarget[] {
  const visual = plan.visual;
  if (
    !visual ||
    visual.takenOverAt !== undefined ||
    visual.chatId !== project.activeChatId
  )
    return [];
  const tasks = new Map(project.tasks.map((task) => [task.id, task]));
  const allWork = plan.stages.flatMap(({ workItems }) => workItems);
  const targets = new Map<string, VisualReviewTarget>();
  for (const dependency of allWork.filter(({ id }) =>
    work.dependencies.includes(id),
  )) {
    const task = dependency.taskId ? tasks.get(dependency.taskId) : undefined;
    if (dependency.kind !== "image") continue;
    if (
      dependency.status !== "succeeded" ||
      !task ||
      task.kind !== "image" ||
      task.status !== "succeeded" ||
      (task.originChatId && task.originChatId !== visual.chatId) ||
      !dependency.assetId
    )
      return [];
    const outputs = imageOutputs(task);
    if (!outputs.includes(dependency.assetId)) return [];
    const needsProductProof = isProductFidelityPlan(visual.proposal);
    const product = needsProductProof
      ? productFidelityEdit(project, plan, task)
      : undefined;
    if (needsProductProof && product?.candidateAssetId !== dependency.assetId)
      return [];
    for (const assetId of outputs) {
      if (targets.has(assetId)) continue;
      targets.set(assetId, {
        originalAssetId: assetId,
        candidateAssetId: assetId,
        sourceTaskId: task.id,
        ...(product && {
          productEdit: product.snapshot,
          productDigest: {
            ...extractProductIdentityDigest(product.profile, {
              skuId: product.binding.skuId,
              stateId: product.binding.functionalStateId,
            }),
            primaryReferenceAssetIds: [product.sourceAssetId],
          },
        }),
      });
    }
  }
  if (!targets.size || targets.size > 16) return [];
  return [...targets.values()];
}

export function visualReviewTargets(
  project: CreationProject,
  plan: StagePlan,
  work: StageWorkItem,
  repairOnly: boolean,
): VisualReviewTarget[] {
  const receipts = work.visualReviewReceipts ?? [];
  return originalReviewTargets(project, plan, work).flatMap((target) => {
    const history = receipts.filter(
      (row) =>
        row.originalAssetId === target.originalAssetId &&
        row.sourceTaskId === target.sourceTaskId,
    );
    const latest = history.at(-1);
    if (latest?.verdict === "approved") return [];
    if (target.productEdit) return repairOnly ? [] : [target];
    const repairLimit = Math.min(
      2,
      plan.visual!.proposal.budgetAndFallback.maxIterations,
    );
    const repair =
      history.filter(({ previousAssetId }) => previousAssetId).length <
      repairLimit
        ? nextRepair(project, plan, work, target, latest)
        : undefined;
    if (repair) return [repair];
    if (repairOnly || latest?.previousAssetId) return [];
    return [target];
  });
}

function nextRepair(
  project: CreationProject,
  plan: StagePlan,
  work: StageWorkItem,
  target: VisualReviewTarget,
  latest: StageVisualReviewReceipt | undefined,
): VisualReviewTarget | undefined {
  if (latest && latest.verdict !== "needs_targeted_repair") return;
  const before = latest?.candidateAssetId ?? target.originalAssetId;
  // Earlier builds stored only the failed candidate and its pins. Match one owning plan.
  if (
    !latest &&
    (work.assetId !== before ||
      work.status !== "failed" ||
      project.stagePlans?.flatMap((p) =>
        p.stages.flatMap(({ workItems }) =>
          workItems.filter(
            (item) =>
              item.visualStep?.kind === "review" &&
              item.assetId === before &&
              item.status === "failed",
          ),
        ),
      ).length !== 1)
  )
    return;
  const comments = (project.reviewComments ?? []).filter(
    (comment) =>
      comment.assetId === before &&
      comment.status === "open" &&
      comment.region &&
      (latest
        ? comment.reviewTaskId === `kvis-repair-${latest.reportId}`
        : comment.sourceTaskId === target.sourceTaskId &&
          comment.reviewTaskId?.startsWith("kvis-repair-")),
  );
  if (!comments.length) return;
  const matched = project.tasks.flatMap((task) => {
    const edit = task.imageEdit;
    if (
      task.kind !== "image" ||
      task.status !== "succeeded" ||
      task.originChatId !== plan.visual?.chatId ||
      !edit ||
      edit.sourceAssetId !== before ||
      edit.crop.regionIds.length !== 1
    )
      return [];
    const region = edit.document.regions.find(
      ({ id }) => id === edit.crop.regionIds[0],
    );
    const finding = comments.find(
      (comment) =>
        task.createdAt >= comment.createdAt &&
        region?.id === `review-${comment.id}`.slice(0, 120),
    );
    if (!region?.runs.length || !finding?.region) return [];
    const { x, y, width: w, height: h } = finding.region;
    const { width, height } = edit.document;
    const bounds = rectangleMask(
      width,
      height,
      { x: x * width, y: y * height },
      { x: (x + w) * width, y: (y + h) * height },
    );
    if (subtractRuns(region.runs, bounds).length) return [];
    const outputs = imageOutputs(task);
    const candidateAssetId = outputs[0];
    if (
      outputs.length !== 1 ||
      !candidateAssetId ||
      candidateAssetId === before ||
      work.visualReviewReceipts?.some(
        (row) => row.candidateAssetId === candidateAssetId,
      )
    )
      return [];
    return [{ ...target, candidateAssetId, repairTask: task }];
  });
  // An edit draft is not authority to silently choose between different outputs.
  return new Set(matched.map(({ candidateAssetId }) => candidateAssetId))
    .size === 1
    ? matched[0]
    : undefined;
}

export function findVisualRepairStage(
  project: CreationProject,
  filter?: {
    planId?: string;
    stageIndex?: number;
    excludeTaskIds?: ReadonlySet<string>;
  },
) {
  for (const plan of (project.stagePlans ?? []).filter(
    ({ id }) => !filter?.planId || filter.planId === id,
  ))
    for (const stage of plan.stages) {
      if (filter?.stageIndex !== undefined && filter.stageIndex !== stage.index)
        continue;
      if (
        stage.status !== "blocked" ||
        plan.stages.some(
          (item) => item.index < stage.index && item.status !== "done",
        )
      )
        continue;
      const targets = stage.workItems.flatMap((work) =>
        work.visualStep?.kind === "review" && work.status === "failed"
          ? visualReviewTargets(project, plan, work, true)
          : [],
      );
      if (
        targets.some(
          ({ repairTask }) => !filter?.excludeTaskIds?.has(repairTask!.id),
        )
      )
        return {
          planId: plan.id,
          stageIndex: stage.index,
          expectedRevision: plan.revision,
          repairTaskIds: targets.map(({ repairTask }) => repairTask!.id),
        };
    }
}
