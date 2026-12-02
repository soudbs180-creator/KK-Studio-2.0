import { assetReviewSchema } from "./assets.ts";
import { z } from "zod";
import {
  confirmedVisualReferencesSchema,
  extractProductIdentityDigest,
  productIdentitySchema,
  visualPlanSchema,
  type ConfirmedVisualReference,
  type ProductIdentityProfile,
  type VisualPlan,
} from "../../packages/creation-contracts/index.ts";
import type { CreationProject } from "./creationTypes.ts";
import { buildProductStructureOntology } from "./visualPlanCompiler.ts";

export const projectVisualInputsSchema = z
  .strictObject({
    assetReviews: z.array(assetReviewSchema).max(2000).optional(),
    profiles: z.array(productIdentitySchema).max(256),
    referencesByChat: z.record(
      z.string().min(1).max(160),
      confirmedVisualReferencesSchema,
    ),
  })
  .superRefine(({ profiles }, ctx) => {
    const revisionById = new Map<string, number>();
    for (const profile of profiles) {
      const previous = revisionById.get(profile.productId) ?? 0;
      if (profile.revision !== previous + 1) {
        ctx.addIssue({
          code: "custom",
          path: ["profiles"],
          message: "产品档案版本须连续且唯一。",
        });
        return;
      }
      revisionById.set(profile.productId, profile.revision);
    }
  });

export type ProjectVisualInputs = z.infer<typeof projectVisualInputsSchema>;

export function latestProductProfiles(
  project: CreationProject,
): ProductIdentityProfile[] {
  const profiles = new Map<string, ProductIdentityProfile>();
  for (const profile of project.visualInputs?.profiles ?? [])
    profiles.set(profile.productId, profile);
  return [...profiles.values()];
}

export function projectVisualReferences(
  project: CreationProject,
): ConfirmedVisualReference[] {
  return project.activeChatId
    ? (project.visualInputs?.referencesByChat[project.activeChatId] ?? [])
    : [];
}

function assertCanvasImage(project: CreationProject, assetId: string) {
  if (
    !project.items.some(
      (item) => item.kind === "image" && item.assetId === assetId,
    )
  )
    throw new Error("请先将参考原图归档到当前画布。");
}

export function saveProjectProduct(
  project: CreationProject,
  input: ProductIdentityProfile,
): ProjectVisualInputs {
  const profile = productIdentitySchema.parse(input);
  const inputs = project.visualInputs ?? { profiles: [], referencesByChat: {} };
  const current = latestProductProfiles(project).find(
    ({ productId }) => productId === profile.productId,
  );
  if (profile.revision !== (current?.revision ?? 0) + 1)
    throw new Error("产品档案已经更新，请重新打开最新版本。");
  if (profile.projectId && profile.projectId !== project.id)
    throw new Error("产品档案不属于当前项目。");
  if (profile.canonicalAssetId !== current?.canonicalAssetId)
    assertCanvasImage(project, profile.canonicalAssetId);
  buildProductStructureOntology(profile);
  return projectVisualInputsSchema.parse({
    ...inputs,
    profiles: [...inputs.profiles, profile],
  });
}

export function saveProjectVisualReferences(
  project: CreationProject,
  refs: ConfirmedVisualReference[],
): ProjectVisualInputs {
  if (!project.activeChatId) throw new Error("请先打开画布对话。");
  const references = confirmedVisualReferencesSchema.parse(refs);
  for (const { assetId } of references) assertCanvasImage(project, assetId);
  const inputs = project.visualInputs ?? { profiles: [], referencesByChat: {} };
  return {
    ...inputs,
    referencesByChat: {
      ...inputs.referencesByChat,
      [project.activeChatId]: references,
    },
  };
}

function productBrief(
  profile: ProductIdentityProfile,
  skuId?: string,
  stateId?: string,
) {
  if (skuId && !profile.skus.some((sku) => sku.skuId === skuId))
    throw new Error("指定配色不在所选档案版本中。");
  if (
    stateId &&
    !profile.functionalStates.some((state) => state.stateId === stateId)
  )
    throw new Error("指定功能状态不在所选档案版本中。");
  const product = extractProductIdentityDigest(profile, { skuId, stateId });
  const { selectedSku, selectedState, criticalComponents } = product;
  return [
    `${product.name}（${profile.category}）`,
    `外形 ${product.silhouetteSummary}，宽高比 ${product.aspectRatioRange.join("–")}`,
    `配色 ${selectedSku.colorName}，材质 ${selectedSku.materialSummary}`,
    selectedState && `状态 ${selectedState.visualIndicators}`,
    ...criticalComponents.map(
      ({ name, exactCount, relativePosition }) =>
        `${name} × ${exactCount}，${relativePosition}`,
    ),
  ]
    .filter(Boolean)
    .join("。")
    .slice(0, 1500);
}

type ProductBinding = VisualPlan["assetBindings"]["products"][number];

function captureInputs(
  project: CreationProject,
  binding?: ProductBinding,
  chosen?: readonly ConfirmedVisualReference[],
) {
  const saved = projectVisualReferences(project);
  const references = chosen ?? saved;
  if (
    references.some(
      ({ assetId, role, feature }) =>
        !saved.some(
          (ref) =>
            ref.assetId === assetId &&
            ref.role === role &&
            ref.feature === feature,
        ),
    )
  )
    throw new Error("参考图用途已变化，请打开设计输入重新确认。");
  for (const { assetId } of references) assertCanvasImage(project, assetId);
  const profile =
    binding &&
    project.visualInputs?.profiles.find(
      (entry) =>
        entry.productId === binding.productId &&
        entry.revision === binding.revision,
    );
  if (binding && !profile) throw new Error("找不到方案使用的产品档案版本。");
  if (
    references.some(
      ({ role, assetId }) =>
        role === "product_identity" && assetId !== profile?.canonicalAssetId,
    )
  )
    throw new Error("产品主体参考须与选定档案的标准图一致。");
  if (!profile && !references.length)
    throw new Error("请选择产品档案或保存参考图用途。");
  return {
    references: [...references],
    productBrief:
      profile &&
      productBrief(profile, binding?.skuId, binding?.functionalStateId),
  };
}

export function assertProjectVisualInputs(
  project: CreationProject,
  proposal: VisualPlan,
) {
  const { products, references, confirmedInputs } = proposal.assetBindings;
  const scopedRefs = projectVisualReferences(project);
  if (!confirmedInputs) {
    const raw = new Set(references.map(({ assetId }) => assetId));
    const source = proposal.preservedContent.sourceAssetId;
    if (
      scopedRefs.some(({ assetId }) => assetId === source || raw.has(assetId))
    )
      throw new Error("画布参考图已指定用途，请从设计输入创建隔离试稿。");
    return;
  }
  const current = captureInputs(
    project,
    products[0],
    confirmedInputs.references,
  );
  if (current.productBrief !== confirmedInputs.productBrief)
    throw new Error("方案中的产品摘要与已保存版本不一致。");
}

export function createConfirmedVisualDraft(
  project: CreationProject,
  goal: string,
  productId?: string,
  modelId?: string,
): VisualPlan {
  const profile = latestProductProfiles(project).find(
    (entry) => entry.productId === productId,
  );
  if (productId && !profile) throw new Error("找不到选定的产品档案。");
  const binding: ProductBinding | undefined = profile && {
    productId: profile.productId,
    revision: profile.revision,
    strictIdentityLock: false,
  };
  return createVisualLayoutDraft(
    project.id,
    goal,
    modelId,
    binding,
    captureInputs(project, binding),
  );
}

export function createVisualLayoutDraft(
  projectId: string,
  goal: string,
  modelId?: string,
  binding?: ProductBinding,
  confirmedInputs?: VisualPlan["assetBindings"]["confirmedInputs"],
): VisualPlan {
  return visualPlanSchema.parse({
    schemaVersion: 1,
    planId: `visual-inputs-${crypto.randomUUID()}`,
    projectId,
    revision: 1,
    createdAt: new Date().toISOString(),
    collaborationMode: "assist",
    userGoal: goal,
    domain: "product_photography",
    complexity: "light",
    purposeAndAudience: {
      usageScenario: "设计试稿",
      targetAudience: "项目设计审核",
    },
    assetBindings: {
      products: binding ? [binding] : [],
      confirmedInputs,
    },
    visualDirection: {
      headlineConcept: goal,
      moodKeywords: ["试稿"],
      commercialTone: "按确认用途执行",
    },
    subjectPlacement: {
      frame: { x: 0.15, y: 0.15, width: 0.7, height: 0.7 },
      areaRatioRange: [0.2, 0.7],
      orientation: "沿用设计目标",
    },
    optics: { lensMm: 50, aperture: "f/5.6" },
    compositionAndWhitespace: {
      layoutArchetype: "按确认构图执行",
      minWhitespaceRatio: 0,
      burnInBrandCopy: false,
    },
    lightingMaterialColor: {
      keyLight: "自然光",
      fillAndRimLight: "自然补光",
      surfaceMaterialFocus: "沿用设计目标",
      paletteNotes: "保留固有配色",
      backgroundCleanliness: "画面清晰",
    },
    preservedContent: {},
    hardConstraints: [
      {
        id: "reference-use",
        category: binding ? "component_structure" : "copy_layer_policy",
        rule: binding
          ? "按已确认档案核对零件名称、数量及位置。"
          : "保留独立文字层，禁止烤入参考品牌及文案。",
      },
    ],
    toolAndModelRouting: {
      primaryControlStrategy: "text_to_image",
      preferredModelId: modelId,
      selectedSkillIds: ["visual.composition-plan"],
      fallbackStrategies: ["layered_composite"],
    },
    outputSpec: {
      width: 1024,
      height: 1024,
      ratio: "1:1",
      count: 1,
      deliverableFormat: "flat_image",
    },
    reviewStandards: {
      requiredHardCheckCategories: [
        binding ? "component_count_and_topology" : "requirement_fulfillment",
      ],
      minSoftAestheticScore: 0.7,
      requireUnmaskedPixelZeroDiff: false,
    },
    taskDependencies: [
      {
        stepId: "concept-draft",
        kind: "generate",
        role: "visual_designer",
        title: "设计试稿",
        dependsOn: [],
        requiresApprovalGate: "plan",
      },
      {
        stepId: "draft-review",
        kind: "review",
        role: "visual_reviewer",
        title: "核对试稿",
        dependsOn: ["concept-draft"],
      },
    ],
    budgetAndFallback: {
      maxIterations: 1,
      costTier: "low",
      requiresUserConfirmation: true,
      fallbackAction: "halt_and_request_user_guidance",
    },
  });
}
