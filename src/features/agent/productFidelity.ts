import type { VisualPlan } from "../../../packages/creation-contracts/index.ts";
import type {
  CreationProject,
  CreationTask,
} from "../../domain/creationTypes.ts";
import {
  mergeRuns,
  rectangleMask,
  subtractRuns,
} from "../../domain/imageEditMask.ts";
import { readImageEditSnapshot } from "../../domain/imageEditSnapshot.ts";
import { projectVisualReferences } from "../../domain/projectVisualInputs.ts";
import type { StagePlan } from "../../domain/stagePlan.ts";

export const productConsistencySkill = "visual.product-consistency-check";
export const requiredProductChecks = [
  "product_identity_consistency",
  "component_count_and_topology",
  "product_proportion_geometry",
] as const;

export function isProductFidelityPlan(plan: VisualPlan) {
  return (
    plan.toolAndModelRouting.primaryControlStrategy === "mask_inpaint" &&
    plan.taskDependencies.some(
      (step) => step.skillId === productConsistencySkill,
    )
  );
}

export function resolveProductFidelitySource(
  project: CreationProject,
  plan: VisualPlan,
) {
  const [binding] = plan.assetBindings.products;
  const { sourceAssetId, frozenRegions, lockedLayerIds } =
    plan.preservedContent;
  const edit = plan.taskDependencies.find(({ kind }) => kind === "edit");
  const review = plan.taskDependencies.find(({ kind }) => kind === "review");
  if (
    !isProductFidelityPlan(plan) ||
    !binding?.strictIdentityLock ||
    plan.assetBindings.products.length !== 1 ||
    plan.assetBindings.references.length !== 0 ||
    !sourceAssetId ||
    !frozenRegions.length ||
    lockedLayerIds.length !== 0 ||
    plan.outputSpec.count !== 1 ||
    plan.outputSpec.deliverableFormat !== "flat_image" ||
    plan.taskDependencies.length !== 2 ||
    edit?.skillId !== "visual.localized-image-edit" ||
    edit.dependsOn.length !== 0 ||
    review?.skillId !== productConsistencySkill ||
    review.dependsOn.length !== 1 ||
    review.dependsOn[0] !== edit.stepId ||
    !requiredProductChecks.every((key) =>
      plan.reviewStandards.requiredHardCheckCategories.includes(key),
    ) ||
    !plan.reviewStandards.requireUnmaskedPixelZeroDiff
  )
    throw new Error(
      "保真方案须固定一个产品、标准原图和保护区，并包含单次蒙版编辑与独立产品审核。",
    );

  const profile = project.visualInputs?.profiles.find(
    ({ productId, revision }) =>
      productId === binding.productId && revision === binding.revision,
  );
  if (
    profile?.canonicalAssetId !== sourceAssetId ||
    !project.items.some(
      ({ kind, assetId, referenceSlot }) =>
        kind === "image" &&
        assetId === sourceAssetId &&
        referenceSlot !== "Mask",
    ) ||
    projectVisualReferences(project).some(
      ({ assetId, role }) =>
        assetId === sourceAssetId && role !== "product_identity",
    )
  )
    throw new Error("标准原图与该产品档案版本或画布中的参考用途不符。");
  if (
    (binding.skuId !== undefined &&
      !profile.skus.some(
        ({ skuId, viewAssetIds }, index) =>
          skuId === binding.skuId &&
          (viewAssetIds.canonical
            ? viewAssetIds.canonical === sourceAssetId
            : index === 0),
      )) ||
    (binding.functionalStateId !== undefined &&
      !profile.functionalStates.some(
        ({ stateId, referenceAssetId }) =>
          stateId === binding.functionalStateId &&
          (!referenceAssetId || referenceAssetId === sourceAssetId),
      ))
  )
    throw new Error("所选配色或产品状态与本次标准图不符。");
  return {
    profile,
    binding,
    sourceAssetId,
    frozenRegions: [
      ...frozenRegions,
      ...profile.protectedRegions.map(({ bounds }) => bounds),
    ],
  };
}

export function productFidelityEdit(
  project: CreationProject,
  plan: StagePlan,
  task: CreationTask,
) {
  const visual = plan.visual;
  const snapshot = readImageEditSnapshot(task.imageEdit);
  if (
    !visual ||
    visual.chatId !== project.activeChatId ||
    task.kind !== "image" ||
    task.status !== "succeeded" ||
    task.originChatId !== visual.chatId ||
    task.createdAt < plan.createdAt ||
    !snapshot
  )
    return;

  const source = resolveProductFidelitySource(project, visual.proposal);
  const output = task.outputs?.[0];
  if (
    snapshot.sourceAssetId !== source.sourceAssetId ||
    task.requestedOutputs !== 1 ||
    task.completedOutputs !== 1 ||
    task.outputs?.length !== 1 ||
    output?.status !== "succeeded" ||
    !output.assetId ||
    output.assetId === source.sourceAssetId ||
    !project.items.some(
      ({ kind, assetId }) => kind === "image" && assetId === output.assetId,
    )
  )
    return;

  const { width, height, regions } = snapshot.document;
  if (
    width !== visual.proposal.outputSpec.width ||
    height !== visual.proposal.outputSpec.height
  )
    return;
  const runs = mergeRuns(
    regions
      .filter(({ id }) => snapshot.crop.regionIds.includes(id))
      .flatMap(({ runs }) => runs),
  );
  const locked = source.frozenRegions.flatMap(({ x, y, width: w, height: h }) =>
    rectangleMask(
      width,
      height,
      { x: x * width, y: y * height },
      { x: (x + w) * width, y: (y + h) * height },
    ),
  );
  const area = (mask: typeof runs) =>
    mask.reduce((total, [, start, end]) => total + end - start, 0);
  if (!runs.length || area(subtractRuns(runs, locked)) !== area(runs)) return;
  return { task, snapshot, candidateAssetId: output.assetId, ...source };
}

export function requireUniqueProductFidelityEdit(
  project: CreationProject,
  plan: StagePlan,
) {
  const source = resolveProductFidelitySource(project, plan.visual!.proposal);
  const eligible = project.tasks.flatMap((task) => {
    if (task.imageEdit?.sourceAssetId !== source.sourceAssetId) return [];
    const edit = productFidelityEdit(project, plan, task);
    return edit ? [edit] : [];
  });
  if (eligible.length !== 1)
    throw new Error(
      "请在当前对话从标准原图归档唯一一张成功的蒙版返工，选区须避开产品保护区。",
    );
  return eligible[0];
}
