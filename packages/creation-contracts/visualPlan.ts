import { z } from "zod";
import {
  confirmedVisualReferencesSchema,
  normalizedBoundsSchema,
  typedVisualReferenceSchema,
  validateTypedVisualReferences,
} from "./productIdentity.ts";
import { containsCredentialText } from "./securityText.ts";
import { KVIS_CONTRACT_VERSION } from "./visualDna.ts";
import {
  visualSkillCostTierSchema,
  visualSkillIdSchema,
} from "./visualSkill.ts";

export const COLLABORATION_MODES = ["direct", "assist", "takeover"] as const;
export type CollaborationMode = (typeof COLLABORATION_MODES)[number];

export const VISUAL_AGENT_ROLES = [
  "visual_director",
  "visual_designer",
  "visual_reviewer",
] as const;
export type VisualAgentRole = (typeof VISUAL_AGENT_ROLES)[number];

export const VISUAL_TASK_DOMAINS = [
  "product_photography",
  "ecommerce_hero",
  "ecommerce_detail",
  "brand_poster",
  "localized_retouch",
  "reverse_analysis",
  "creative_campaign",
  "multi_size_adaptation",
] as const;
export type VisualTaskDomain = (typeof VISUAL_TASK_DOMAINS)[number];

export const VISUAL_COMPLEXITY_TIERS = [
  "light",
  "standard",
  "complex_exploration",
  "series",
  "localized_edit",
] as const;
export type VisualComplexityTier = (typeof VISUAL_COMPLEXITY_TIERS)[number];

export const VISUAL_CONTROL_STRATEGIES = [
  "deterministic_local",
  "mask_inpaint",
  "layered_composite",
  "svg_composition_guide",
  "multi_reference_control",
  "comfy_workflow",
  "text_to_image",
] as const;
export type VisualControlStrategy = (typeof VISUAL_CONTROL_STRATEGIES)[number];

const safeId = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9._:-]+$/);
const safeText = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (value) => !containsCredentialText(value),
      "VisualPlan 字段不得包含密钥或凭据",
    );
const assetIdSchema = z.string().regex(/^asset-[a-f0-9]{24}$/);
const ratio = z.number().finite().min(0).max(1);

export const visualPlanOpticsSchema = z.strictObject({
  lensMm: z.number().finite().min(4).max(2000),
  aperture: z
    .string()
    .regex(/^(?:f\/)?(?:\d+(?:\.\d+)?)$/)
    .refine((s) => {
      const n = Number(s.replace("f/", ""));
      return n >= 0.7 && n <= 64;
    }, "光圈值须在 f/0.7 至 f/64 之间"),
  focalDistance: safeText(80).optional(),
  cameraBody: safeText(120).optional(),
  depthOfField: z.enum(["shallow", "deep", "natural"]).optional(),
  shotScale: z.enum(["ECU", "CU", "MCU", "MS", "WS", "EWS"]).optional(),
  cameraAngle: z
    .enum(["bird-eye", "high-angle", "eye-level", "low-angle", "dutch-angle"])
    .optional(),
  azimuthDeg: z.number().finite().min(-180).max(180).optional(),
  elevationDeg: z.number().finite().min(-90).max(90).optional(),
  perspectiveNote: safeText(200).optional(),
});
export type VisualPlanOptics = z.infer<typeof visualPlanOpticsSchema>;

export const visualPlanProductBindingSchema = z.strictObject({
  productId: safeId,
  revision: z.number().int().min(1),
  skuId: safeId.optional(),
  functionalStateId: safeId.optional(),
  strictIdentityLock: z.boolean().default(true),
});

export const visualPlanHardConstraintSchema = z.strictObject({
  id: safeId,
  category: z.enum([
    "product_identity",
    "component_structure",
    "proportion_geometry",
    "protected_region",
    "copy_layer_policy",
    "human_ergonomics",
    "user_mandate",
  ]),
  rule: safeText(400),
});

export const visualPlanSoftPreferenceSchema = z.strictObject({
  id: safeId,
  sourceDnaRuleId: safeId.optional(),
  preference: safeText(300),
  weight: ratio.default(0.7),
});

export const visualPlanDagStepSchema = z.strictObject({
  stepId: safeId,
  title: safeText(120),
  role: z.enum(VISUAL_AGENT_ROLES),
  kind: z.enum([
    "analyze",
    "plan",
    "control_prep",
    "generate",
    "edit",
    "review",
    "compose",
  ]),
  skillId: visualSkillIdSchema.optional(),
  dependsOn: z.array(safeId).max(16).default([]),
  requiresApprovalGate: z.enum(["plan", "result"]).optional(),
});
export type VisualPlanDagStep = z.infer<typeof visualPlanDagStepSchema>;

function hasDagCycle(steps: readonly VisualPlanDagStep[]): boolean {
  const ids = new Set(steps.map((s) => s.stepId));
  const indegree = new Map(steps.map((s) => [s.stepId, 0]));
  const adj = new Map(steps.map((s) => [s.stepId, [] as string[]]));
  for (const step of steps) {
    for (const dep of step.dependsOn) {
      if (!ids.has(dep) || dep === step.stepId) return true;
      indegree.set(step.stepId, (indegree.get(step.stepId) ?? 0) + 1);
      adj.get(dep)!.push(step.stepId);
    }
  }
  const queue = [...indegree.entries()]
    .filter(([, deg]) => deg === 0)
    .map(([id]) => id);
  let visited = 0;
  while (queue.length > 0) {
    const current = queue.shift()!;
    visited += 1;
    for (const next of adj.get(current) ?? []) {
      const deg = (indegree.get(next) ?? 1) - 1;
      indegree.set(next, deg);
      if (deg === 0) queue.push(next);
    }
  }
  return visited !== steps.length;
}

export const visualPlanSchema = z
  .strictObject({
    schemaVersion: z.literal(KVIS_CONTRACT_VERSION),
    planId: safeId,
    projectId: safeId,
    revision: z.number().int().min(1),
    createdAt: safeText(64),
    collaborationMode: z.enum(COLLABORATION_MODES),
    userGoal: safeText(2000),
    domain: z.enum(VISUAL_TASK_DOMAINS),
    complexity: z.enum(VISUAL_COMPLEXITY_TIERS),
    purposeAndAudience: z.strictObject({
      usageScenario: safeText(200),
      targetAudience: safeText(200),
      channel: safeText(80).optional(),
    }),
    assetBindings: z.strictObject({
      products: z.array(visualPlanProductBindingSchema).max(8).default([]),
      references: z.array(typedVisualReferenceSchema).max(16).default([]),
      confirmedInputs: z
        .strictObject({
          references: confirmedVisualReferencesSchema,
          productBrief: safeText(1500).optional(),
        })
        .optional(),
      appliedDnaRuleRefs: z
        .array(
          z.strictObject({
            ruleId: safeId,
            version: z.number().int().min(1),
          }),
        )
        .max(32)
        .default([]),
    }),
    visualDirection: z.strictObject({
      headlineConcept: safeText(300),
      moodKeywords: z.array(safeText(60)).min(1).max(12),
      commercialTone: safeText(200),
    }),
    subjectPlacement: z.strictObject({
      frame: normalizedBoundsSchema,
      areaRatioRange: z
        .tuple([ratio, ratio])
        .refine(([min, max]) => min <= max, "主体占比区间无效"),
      orientation: safeText(120),
    }),
    optics: visualPlanOpticsSchema,
    compositionAndWhitespace: z.strictObject({
      layoutArchetype: safeText(120),
      safeWhitespaceZones: z.array(normalizedBoundsSchema).max(8).default([]),
      minWhitespaceRatio: ratio,
      burnInBrandCopy: z.literal(false),
      editableCopyBlocks: z.number().int().min(0).max(16).default(0),
    }),
    lightingMaterialColor: z.strictObject({
      keyLight: safeText(200),
      fillAndRimLight: safeText(200),
      surfaceMaterialFocus: safeText(240),
      paletteNotes: safeText(200),
      backgroundCleanliness: safeText(200),
    }),
    poseAndSpatialRelation: z
      .strictObject({
        humanInteraction: safeText(240).optional(),
        handProductContact: safeText(240).optional(),
        spatialLayers: safeText(240),
      })
      .optional(),
    preservedContent: z.strictObject({
      sourceAssetId: assetIdSchema.optional(),
      lockedLayerIds: z.array(safeId).max(32).default([]),
      frozenRegions: z.array(normalizedBoundsSchema).max(32).default([]),
    }),
    editableRegions: z.array(normalizedBoundsSchema).max(32).default([]),
    hardConstraints: z.array(visualPlanHardConstraintSchema).min(1).max(32),
    softPreferences: z
      .array(visualPlanSoftPreferenceSchema)
      .max(32)
      .default([]),
    toolAndModelRouting: z.strictObject({
      primaryControlStrategy: z.enum(VISUAL_CONTROL_STRATEGIES),
      selectedSkillIds: z.array(visualSkillIdSchema).min(1).max(8),
      requiredModelTraits: z.array(safeText(64)).max(12).default([]),
      preferredModelId: safeText(120).optional(),
      fallbackStrategies: z
        .array(z.enum(VISUAL_CONTROL_STRATEGIES))
        .min(1)
        .max(4),
    }),
    outputSpec: z.strictObject({
      width: z.number().int().min(64).max(16384),
      height: z.number().int().min(64).max(16384),
      ratio: z.string().regex(/^\d+:\d+$/),
      count: z.number().int().min(1).max(16),
      deliverableFormat: z.enum(["flat_image", "layered_artboard"]),
    }),
    reviewStandards: z.strictObject({
      requiredHardCheckCategories: z.array(safeText(80)).min(1).max(16),
      minSoftAestheticScore: ratio,
      requireUnmaskedPixelZeroDiff: z.boolean(),
    }),
    taskDependencies: z.array(visualPlanDagStepSchema).min(1).max(24),
    directionComparison: z
      .strictObject({
        drafts: z
          .array(z.strictObject({ stepId: safeId, brief: safeText(400) }))
          .min(2)
          .max(3),
        reviewStepId: safeId,
        finishStepId: safeId,
        draftSize: z
          .string()
          .regex(/^\d{2,4}x\d{2,4}$/)
          .optional(),
      })
      .optional(),
    budgetAndFallback: z.strictObject({
      maxIterations: z.number().int().min(1).max(5),
      costTier: visualSkillCostTierSchema,
      maxEstimatedCostUsd: z.number().finite().min(0).max(500).optional(),
      requiresUserConfirmation: z.boolean(),
      fallbackAction: z.enum([
        "switch_control_strategy",
        "deliver_layered_draft_for_takeover",
        "halt_and_request_user_guidance",
      ]),
    }),
  })
  .superRefine((plan, ctx) => {
    try {
      validateTypedVisualReferences(plan.assetBindings.references);
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        path: ["assetBindings", "references"],
        message: error instanceof Error ? error.message : "参考图角色冲突",
      });
    }
    const stepIds = new Set(plan.taskDependencies.map((s) => s.stepId));
    if (stepIds.size !== plan.taskDependencies.length) {
      ctx.addIssue({
        code: "custom",
        path: ["taskDependencies"],
        message: "VisualPlan 步骤 ID 不得重复",
      });
      return;
    }
    if (hasDagCycle(plan.taskDependencies)) {
      ctx.addIssue({
        code: "custom",
        path: ["taskDependencies"],
        message: "VisualPlan 任务依赖存在循环或悬空节点",
      });
    }
    const comparison = plan.directionComparison;
    if (comparison) {
      const { drafts, reviewStepId, finishStepId } = comparison;
      const byId = new Map(
        plan.taskDependencies.map((step) => [step.stepId, step]),
      );
      const draftIds = new Set(drafts.map(({ stepId }) => stepId));
      const reviewed = byId.get(reviewStepId);
      const finished = byId.get(finishStepId);
      const uniqueBriefs = new Set(
        drafts.map(({ brief }) =>
          brief.normalize("NFKC").replace(/\s+/g, " ").toLowerCase(),
        ),
      );
      const validSize = comparison.draftSize?.split("x").map(Number);
      if (
        plan.collaborationMode !== "assist" ||
        !(
          plan.budgetAndFallback.maxEstimatedCostUsd &&
          plan.budgetAndFallback.maxEstimatedCostUsd > 0
        ) ||
        draftIds.size !== drafts.length ||
        uniqueBriefs.size !== drafts.length ||
        byId.size !== drafts.length + 2 ||
        draftIds.has(finishStepId) ||
        draftIds.has(reviewStepId) ||
        [...draftIds].some((id) => {
          const draft = byId.get(id);
          return (
            draft?.kind !== "generate" ||
            draft.dependsOn.length !== 0 ||
            Boolean(draft.requiresApprovalGate)
          );
        }) ||
        reviewed?.kind !== "review" ||
        reviewed.requiresApprovalGate === "plan" ||
        reviewed.dependsOn.length !== draftIds.size ||
        new Set(reviewed.dependsOn).size !== draftIds.size ||
        reviewed.dependsOn.some((id) => !draftIds.has(id)) ||
        finished?.kind !== "generate" ||
        finished.dependsOn.length !== 1 ||
        finished.dependsOn[0] !== reviewStepId ||
        (validSize &&
          (validSize.some((edge) => edge < 64) ||
            validSize[0] > plan.outputSpec.width ||
            validSize[1] > plan.outputSpec.height ||
            validSize[0] * plan.outputSpec.height !==
              validSize[1] * plan.outputSpec.width))
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["directionComparison"],
          message:
            "方向比选须有预算上限、2 至 3 个不同草稿、一次统一审核和一个依赖该审核的继续步骤。草稿尺寸须与成品同画幅。",
        });
      }
    }
    const hasLockedProduct = plan.assetBindings.products.some(
      (p) => p.strictIdentityLock,
    );
    if (
      plan.assetBindings.confirmedInputs &&
      (plan.assetBindings.references.length > 0 ||
        plan.preservedContent.sourceAssetId !== undefined ||
        plan.assetBindings.products.length > 1 ||
        Boolean(plan.assetBindings.confirmedInputs.productBrief) !==
          (plan.assetBindings.products.length === 1))
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["assetBindings", "confirmedInputs"],
        message: "隔离试稿只接受已确认要点和一份固定版本的产品档案。",
      });
    }
    if (
      hasLockedProduct &&
      plan.toolAndModelRouting.primaryControlStrategy === "text_to_image"
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["toolAndModelRouting", "primaryControlStrategy"],
        message:
          "绑定严格产品身份锁定的商业任务禁止仅靠纯文本 text_to_image 盲生，须选择参考控图、蒙版、分层合成或 SVG 控图策略",
      });
    }
  });
export type VisualPlan = z.infer<typeof visualPlanSchema>;
