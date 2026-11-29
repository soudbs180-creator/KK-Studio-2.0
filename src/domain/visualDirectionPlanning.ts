import type {
  NormalizedBounds,
  VisualPlan,
  VisualPlanDagStep,
} from "../../packages/creation-contracts/index.ts";
import type { CreationProject } from "./creationTypes.ts";
import { CameraOpticsSchema } from "./cameraOptics.ts";
import {
  VISUAL_SKILL_LABELS,
  selectDynamicVisualSkills,
} from "./visualSkillCatalog.ts";
import {
  planLightingAndMaterial,
  planPosterTypographyZones,
} from "./visualSkillOperators.ts";

export const visualRoleForStep = {
  analyze: "visual_director",
  plan: "visual_director",
  control_prep: "visual_designer",
  generate: "visual_designer",
  edit: "visual_designer",
  compose: "visual_designer",
  review: "visual_reviewer",
} satisfies Record<VisualPlanDagStep["kind"], VisualPlanDagStep["role"]>;

export const visualRoleLabels: Record<VisualPlanDagStep["role"], string> = {
  visual_director: "视觉总监",
  visual_designer: "视觉设计师",
  visual_reviewer: "独立视觉审核师",
};

export const visualDraftSkillLabels = VISUAL_SKILL_LABELS;

function layout(feature: string | undefined, minimum: number) {
  const split = Math.max(0.2, minimum);
  const gap = 0.05;
  if (split > 0.85)
    throw new Error("当前留白要求压缩了主体区，请调整视觉规则再创建试稿。");
  const bottom = feature === "顶部留白";
  const right = feature === "主体靠右";
  const left = feature === "主体靠左" || feature === "右侧留白";
  const centered = !bottom && !left && !right;
  const bands: NormalizedBounds[] = bottom
    ? [{ x: 0, y: 0, width: 1, height: split }]
    : centered
      ? [
          { x: 0, y: 0, width: split / 2, height: 1 },
          { x: 1 - split / 2, y: 0, width: split / 2, height: 1 },
        ]
      : [{ x: left ? 1 - split : 0, y: 0, width: split, height: 1 }];
  const frame: NormalizedBounds = bottom
    ? { x: 0.15, y: split + gap, width: 0.7, height: 1 - split - 2 * gap }
    : {
        x: (centered ? split / 2 : right ? split : 0) + gap,
        y: 0.15,
        width: 1 - split - 2 * gap,
        height: 0.7,
      };
  const label = bottom
    ? "主体靠下，顶部留白"
    : right
      ? "主体靠右，左侧留白"
      : left
        ? "主体靠左，右侧留白"
        : "主体居中，两侧留白";
  return { frame, bands, label, split };
}

export function prepareDirectedVisualDraft(
  plan: VisualPlan,
  project: CreationProject,
): VisualPlan {
  const composition = plan.assetBindings.confirmedInputs?.references.find(
    ({ role }) => role === "composition",
  );
  const { frame, bands, label, split } = layout(
    composition?.feature,
    plan.compositionAndWhitespace.minWhitespaceRatio,
  );
  const binding = plan.assetBindings.products[0];
  const product =
    binding &&
    project.visualInputs?.profiles.find(
      ({ productId, revision }) =>
        productId === binding.productId && revision === binding.revision,
    );
  const macro = /微距|纹理特写|macro/i.test(plan.userGoal);
  const photograph =
    Boolean(product) ||
    macro ||
    /商业摄影|产品照片|静物|主图/.test(plan.userGoal);
  const optics = photograph
    ? CameraOpticsSchema.parse({
        lensMm: macro ? 105 : 85,
        aperture: "f/8",
        cameraAngle: "eye-level",
        shotScale: macro ? "ECU" : "CU",
        depthOfField: macro ? "shallow" : "natural",
      })
    : plan.optics;
  const area = frame.width * frame.height;
  const selectedSkillIds = selectDynamicVisualSkills({
    userGoal: plan.userGoal,
    domain: plan.domain,
    complexity: plan.complexity,
    hasProductIdentity: Boolean(product),
    targetModelId: plan.toolAndModelRouting.preferredModelId,
  });
  const materialHints = product?.materialsAndColors ?? [];
  const lightingMaterialColor = selectedSkillIds.includes(
    "visual.lighting-material-plan",
  )
    ? planLightingAndMaterial(plan, materialHints)
    : plan.lightingMaterialColor;
  const basePlan: VisualPlan = {
    ...plan,
    taskDependencies: plan.taskDependencies.map((step) =>
      step.kind === "review"
        ? { ...step, skillId: "visual.image-quality-assess" }
        : step,
    ),
    optics,
    lightingMaterialColor,
    subjectPlacement: {
      frame,
      areaRatioRange: [area, area],
      orientation: label,
    },
    compositionAndWhitespace: {
      ...plan.compositionAndWhitespace,
      layoutArchetype: label,
      minWhitespaceRatio: split,
      safeWhitespaceZones: bands,
    },
    toolAndModelRouting: {
      ...plan.toolAndModelRouting,
      selectedSkillIds,
    },
  };
  return selectedSkillIds.includes("visual.poster-typography")
    ? planPosterTypographyZones(basePlan).plan
    : basePlan;
}
