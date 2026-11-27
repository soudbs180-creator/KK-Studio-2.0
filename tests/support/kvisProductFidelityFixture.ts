import { productIdentitySchema } from "../../packages/creation-contracts/index.ts";
import { createTask } from "../../src/domain/creationModel.ts";
import type { CreationProject } from "../../src/domain/creationTypes.ts";
import { saveProjectProduct } from "../../src/domain/projectVisualInputs.ts";
import { reconcileProjectCanvas } from "../../src/domain/projectCanvas.ts";
import { step, visualPlan } from "./kvisPlanFixture.ts";

export function productFidelityFixture(
  project: CreationProject,
  sourceAssetId: string,
  candidateAssetId: string,
  now = Date.now(),
) {
  const profile = productIdentitySchema.parse({
    schemaVersion: 1,
    productId: "speaker",
    revision: 1,
    name: "岩灰音箱",
    category: "音频",
    canonicalAssetId: sourceAssetId,
    geometryInvariants: {
      aspectRatioRange: [1.8, 2.1],
      silhouetteSummary: "圆角机身",
    },
    materialsAndColors: ["磨砂铝"],
    protectedRegions: [
      {
        id: "logotype",
        label: "铭牌区",
        bounds: { x: 0.75, y: 0, width: 0.25, height: 0.125 },
        reason: "保留铭牌原像素",
      },
    ],
    skus: [
      {
        skuId: "standard",
        name: "标准款",
        colorName: "岩灰",
        materialSummary: "磨砂铝",
      },
    ],
    components: [
      { id: "knob", name: "音量旋钮", exactCount: 1, relativePosition: "顶面" },
    ],
    updatedAt: "2026-11-27",
  });
  const items = [
    ...project.items,
    {
      id: "fidelity-standard",
      assetId: sourceAssetId,
      kind: "image" as const,
      title: "音箱标准图",
      description: "",
    },
    {
      id: "fidelity-edit",
      assetId: candidateAssetId,
      kind: "image" as const,
      title: "蒙版返工结果",
      description: "",
    },
  ];
  const proposal = visualPlan([
    {
      ...step("edit", "edit", "visual_designer"),
      skillId: "visual.localized-image-edit",
    },
    {
      ...step("review", "review", "visual_reviewer", ["edit"]),
      skillId: "visual.product-consistency-check",
    },
  ]);
  proposal.projectId = project.id;
  proposal.complexity = "localized_edit";
  proposal.assetBindings.products = [
    { productId: profile.productId, revision: 1, strictIdentityLock: true },
  ];
  proposal.preservedContent.sourceAssetId = sourceAssetId;
  proposal.preservedContent.frozenRegions = [
    { x: 0.25, y: 0.25, width: 0.5, height: 0.5 },
  ];
  proposal.toolAndModelRouting.primaryControlStrategy = "mask_inpaint";
  proposal.toolAndModelRouting.selectedSkillIds = [
    "visual.localized-image-edit",
    "visual.product-consistency-check",
  ];
  proposal.outputSpec = {
    width: 64,
    height: 64,
    ratio: "1:1",
    count: 1,
    deliverableFormat: "flat_image",
  };
  proposal.reviewStandards.requiredHardCheckCategories = [
    "product_identity_consistency",
    "component_count_and_topology",
    "product_proportion_geometry",
    "unmasked_content_preservation",
  ];
  proposal.reviewStandards.requireUnmaskedPixelZeroDiff = true;
  const task = {
    ...createTask(project),
    id: "completed-fidelity-edit",
    kind: "image" as const,
    originChatId: project.activeChatId,
    createdAt: now + 1,
    status: "succeeded" as const,
    requestedOutputs: 1,
    completedOutputs: 1,
    imageEdit: {
      sourceAssetId,
      groupId: "fidelity-mask",
      document: {
        width: 64,
        height: 64,
        regions: [
          { id: "background", runs: [[0, 0, 4] as [number, number, number]] },
        ],
      },
      crop: { x: 0, y: 0, width: 4, height: 1, regionIds: ["background"] },
      nativeMask: false,
    },
    outputs: [
      {
        index: 0,
        status: "succeeded" as const,
        assetId: candidateAssetId,
        model: "fixture",
        createdAt: now + 1,
      },
    ],
  };
  const next = {
    ...project,
    items,
    canvas: reconcileProjectCanvas(project.canvas, items),
    tasks: [task],
  };
  return {
    project: { ...next, visualInputs: saveProjectProduct(next, profile) },
    proposal,
    profile,
    task,
  };
}
