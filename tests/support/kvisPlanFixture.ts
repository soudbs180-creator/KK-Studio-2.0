import {
  type VisualPlan,
  type VisualPlanDagStep,
  visualPlanSchema,
} from "../../packages/creation-contracts/index.ts";

export const timestamp = 1795699200000;
const frame = { x: 0.1, y: 0.1, width: 0.5, height: 0.5 };
export const model = "fixture-vision";
export const goal = "生成一张护肤品主图";
export const step = (
  stepId: string,
  kind: VisualPlanDagStep["kind"],
  role: VisualPlanDagStep["role"],
  dependsOn: string[] = [],
  requiresApprovalGate?: VisualPlanDagStep["requiresApprovalGate"],
): VisualPlanDagStep => ({
  stepId,
  kind,
  role,
  title: stepId,
  dependsOn,
  requiresApprovalGate,
});

export function visualPlan(
  taskDependencies: VisualPlanDagStep[],
  confirmation = false,
): VisualPlan {
  return visualPlanSchema.parse({
    schemaVersion: 1,
    planId: "visual-plan",
    projectId: "fixture-project",
    revision: 1,
    createdAt: new Date(timestamp).toISOString(),
    collaborationMode: "assist",
    userGoal: goal,
    domain: "ecommerce_hero",
    complexity: "standard",
    purposeAndAudience: {
      usageScenario: "电商首图",
      targetAudience: "护肤品消费者",
    },
    assetBindings: {},
    visualDirection: {
      headlineConcept: goal,
      moodKeywords: ["干净"],
      commercialTone: "克制的商业摄影",
    },
    subjectPlacement: {
      frame,
      areaRatioRange: [0.2, 0.5],
      orientation: "正面",
    },
    optics: { lensMm: 85, aperture: "f/5.6" },
    compositionAndWhitespace: {
      layoutArchetype: "居中",
      minWhitespaceRatio: 0.2,
      burnInBrandCopy: false,
    },
    lightingMaterialColor: {
      keyLight: "侧面柔光",
      fillAndRimLight: "弱补光",
      surfaceMaterialFocus: "玻璃反光",
      paletteNotes: "低饱和",
      backgroundCleanliness: "无杂物",
    },
    preservedContent: {},
    hardConstraints: [
      {
        id: "structure",
        category: "component_structure",
        rule: "保留商品结构",
      },
    ],
    toolAndModelRouting: {
      primaryControlStrategy: "multi_reference_control",
      selectedSkillIds: ["visual.composition-plan"],
      preferredModelId: model,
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
      requiredHardCheckCategories: ["component_structure"],
      minSoftAestheticScore: 0.7,
      requireUnmaskedPixelZeroDiff: false,
    },
    taskDependencies,
    budgetAndFallback: {
      maxIterations: 2,
      costTier: "zero",
      requiresUserConfirmation: confirmation,
      fallbackAction: "halt_and_request_user_guidance",
    },
  });
}
