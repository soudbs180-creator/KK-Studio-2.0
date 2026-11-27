import {
  REFERENCE_USE_LABELS,
  type ProductIdentityProfile,
  type VisualPlan,
  type VisualPlanDagStep,
  visualPlanSchema,
} from "../../packages/creation-contracts/index.ts";
import { compileOpticsPrompt } from "./cameraOptics.ts";
import {
  type LayeredArtboard,
  type LayeredSceneLayer,
  layeredArtboardSchema,
} from "./layeredSceneModel.ts";
import { OntologyGraph } from "./ontologyGraph.ts";
import { visualPlanDnaNotes } from "./visualPlanDna.ts";
import { MAX_STAGE_GENERATION_COUNT } from "./stageGenerationParameters.ts";
import {
  casAdvanceStage,
  createStagePlan,
  stagePlanSchema,
  type StageInput,
  type StagePlan,
  type StageWorkItem,
  type StageWorkItemKind,
} from "./stagePlan.ts";

/**
 * Projects a ProductIdentityProfile into the existing deterministic OntologyGraph
 * to validate structural acyclicity and query component relationships without
 * duplicating graph algorithms.
 */
export function buildProductStructureOntology(
  profile: ProductIdentityProfile,
): OntologyGraph {
  const graph = new OntologyGraph();
  const rootId = `product:${profile.productId}`;
  graph.addEntity({
    id: rootId,
    name: profile.name,
    type: "Product",
    properties: {
      category: profile.category,
      revision: profile.revision,
      aspectRatioRange: profile.geometryInvariants.aspectRatioRange,
    },
  });

  for (const comp of profile.components) {
    graph.addEntity({
      id: `comp:${comp.id}`,
      name: comp.name,
      type: "Component",
      properties: {
        exactCount: comp.exactCount,
        relativePosition: comp.relativePosition,
        critical: comp.critical,
      },
    });
  }
  for (const comp of profile.components) {
    const parentId = comp.parentComponentId
      ? `comp:${comp.parentComponentId}`
      : rootId;
    graph.connect(`comp:${comp.id}`, parentId, "PART_OF");
  }
  for (const marking of profile.markingsAndControls) {
    const markEntityId = `mark:${marking.id}`;
    graph.addEntity({
      id: markEntityId,
      name: marking.label,
      type: marking.kind,
      properties: {
        exactText: marking.exactText ?? null,
        preserveStrategy: marking.preserveStrategy,
      },
    });
    graph.connect(rootId, markEntityId, "HAS_ATTRIBUTE");
  }

  const cycleCheck = graph.detectCycles();
  if (cycleCheck.hasCycle) {
    throw new Error(
      `PRODUCT_ONTOLOGY_CYCLE: 产品 ${profile.productId} 组件结构存在循环依赖`,
    );
  }
  return graph;
}

function mapStepKindToWorkItemKind(
  kind: VisualPlanDagStep["kind"],
): StageWorkItemKind {
  if (kind === "generate" || kind === "edit") return "image";
  if (kind === "compose") return "merge";
  return "text";
}

function topologicalOrderSteps(
  steps: readonly VisualPlanDagStep[],
): VisualPlanDagStep[] {
  const byId = new Map(steps.map((s) => [s.stepId, s]));
  const indegree = new Map(steps.map((s) => [s.stepId, s.dependsOn.length]));
  const ready = steps
    .filter((s) => s.dependsOn.length === 0)
    .map((s) => s.stepId)
    .sort();
  const ordered: VisualPlanDagStep[] = [];

  while (ready.length > 0) {
    const id = ready.shift()!;
    ordered.push(byId.get(id)!);
    for (const candidate of steps) {
      if (!candidate.dependsOn.includes(id)) continue;
      const nextDeg = (indegree.get(candidate.stepId) ?? 1) - 1;
      indegree.set(candidate.stepId, nextDeg);
      if (nextDeg === 0) {
        ready.push(candidate.stepId);
        ready.sort();
      }
    }
  }
  return ordered;
}

function stagePhase(kind: VisualPlanDagStep["kind"]) {
  if (kind === "review") return "review";
  if (kind === "generate" || kind === "edit" || kind === "compose")
    return "execute";
  return "prepare";
}

function partitionStages(
  ordered: readonly VisualPlanDagStep[],
  plan: VisualPlan,
  workItems: ReadonlyMap<string, StageWorkItem[]>,
): StageInput[] {
  const details = {
    prepare: {
      name: "视觉策略与控图准备",
      goal: plan.visualDirection.headlineConcept,
    },
    execute: {
      name: "受控视觉生成与编辑",
      goal: `${plan.outputSpec.ratio} · ${plan.toolAndModelRouting.primaryControlStrategy}`,
    },
    review: {
      name: "独立视觉质量审核",
      goal: `硬约束核验 (${plan.reviewStandards.requiredHardCheckCategories.length} 项) 与审美评估`,
    },
  };
  const stages: StageInput[] = [];
  let previousStep: VisualPlanDagStep | undefined;
  for (const step of ordered) {
    const phase = stagePhase(step.kind);
    const items = workItems.get(step.stepId)!;
    const current = stages.at(-1);
    if (
      current &&
      previousStep &&
      stagePhase(previousStep.kind) === phase &&
      !previousStep.requiresApprovalGate &&
      !step.requiresApprovalGate
    ) {
      current.workItems.push(...items);
    } else {
      stages.push({
        ...details[phase],
        workItems: [...items],
        approvalGate:
          step.requiresApprovalGate ??
          (phase === "review" && plan.collaborationMode === "assist"
            ? "result"
            : undefined),
      });
    }
    previousStep = step;
  }
  if (
    plan.budgetAndFallback.requiresUserConfirmation ||
    (plan.outputSpec.count >= 16 &&
      ordered.some((step) => mapStepKindToWorkItemKind(step.kind) === "image"))
  ) {
    // The existing executor requests result review after a plan-approved stage.
    stages[0].approvalGate = "plan";
  }
  const direction = plan.directionComparison;
  if (direction) {
    stages[0].name = "方向草稿";
    stages[0].goal = "生成独立方向草稿，用于统一审核。";
    stages[1].name = "方向比选";
    stages[1].goal = "查看统一审核依据，再选定一个方向。";
    stages[2].name = "所选方向精绘";
    stages[2].approvalGate = "plan";
  }
  return stages;
}

function compileWorkItems(
  plan: VisualPlan,
  ordered: readonly VisualPlanDagStep[],
  nowMs: number,
  hasBudgetGate: boolean,
): Map<string, StageWorkItem[]> {
  const compiledPrompt = compileVisualPlanPrompt(plan);
  const taken = new Set(ordered.map(({ stepId }) => stepId));
  const compiled = new Map<string, StageWorkItem[]>();
  const { ratio, width, height, count } = plan.outputSpec;
  const { products, references } = plan.assetBindings;
  const { sourceAssetId, lockedLayerIds, frozenRegions } =
    plan.preservedContent;
  const canUseImageGeneration =
    plan.toolAndModelRouting.primaryControlStrategy === "text_to_image" &&
    plan.outputSpec.deliverableFormat === "flat_image" &&
    (hasBudgetGate ||
      plan.budgetAndFallback.maxEstimatedCostUsd === undefined) &&
    !plan.reviewStandards.requireUnmaskedPixelZeroDiff &&
    !sourceAssetId &&
    lockedLayerIds.length === 0 &&
    frozenRegions.length === 0 &&
    (products.length === 0 ||
      (plan.assetBindings.confirmedInputs &&
        products.every((product) => !product.strictIdentityLock))) &&
    references.length === 0 &&
    plan.editableRegions.length === 0 &&
    plan.compositionAndWhitespace.editableCopyBlocks === 0;
  for (const step of ordered) {
    const kind = mapStepKindToWorkItemKind(step.kind);
    const dependencies = step.dependsOn.flatMap((id) =>
      compiled.get(id)!.map((work) => work.id),
    );
    const workItems: StageWorkItem[] = [];
    const draft = plan.directionComparison?.drafts.find(
      ({ stepId }) => stepId === step.stepId,
    );
    const comparedDraftSize = draft && plan.directionComparison?.draftSize;
    let remaining = kind === "image" && !draft ? count : 1;
    let batchNumber = 1;
    while (remaining > 0) {
      let id = step.stepId;
      if (workItems.length > 0) {
        do id = `${step.stepId}:kvis-batch-${++batchNumber}`;
        while (taken.has(id));
        taken.add(id);
      }
      const batchCount = Math.min(remaining, MAX_STAGE_GENERATION_COUNT);
      workItems.push({
        id,
        kind,
        visualStep: {
          id: step.stepId,
          kind: step.kind,
          requiresAdapter:
            step.kind !== "generate" ||
            !canUseImageGeneration ||
            !!step.skillId,
        },
        prompt:
          kind === "image"
            ? draft
              ? `${compiledPrompt.positivePrompt}\n方向草稿：${step.title}。${draft.brief}`.slice(
                  0,
                  4000,
                )
              : compiledPrompt.positivePrompt
            : `[${step.role}${step.skillId ? `:${step.skillId}` : ""}] ${step.title}`,
        dependencies: [...new Set(dependencies)],
        status: "queued",
        model: plan.toolAndModelRouting.preferredModelId,
        params:
          kind === "image"
            ? {
                ratio,
                imageSize: comparedDraftSize || `${width}x${height}`,
                count: batchCount,
              }
            : { count: 1 },
        createdAt: nowMs,
        updatedAt: nowMs,
      });
      remaining -= batchCount;
    }
    compiled.set(step.stepId, workItems);
  }
  return compiled;
}

/**
 * Compiles a versioned VisualPlan directly into KK Design's canonical StagePlan
 * (`CreationProject.stagePlans`), avoiding any parallel execution queue.
 */
export function compileVisualPlanToStagePlan(
  rawPlan: VisualPlan,
  nowMs = Date.now(),
): StagePlan {
  return buildStagePlan(rawPlan, nowMs);
}

/** Stores the contract needed by the host for budget, review and recovery. */
export function prepareVisualStagePlan(
  rawPlan: VisualPlan,
  chatId: string,
  nowMs = Date.now(),
): StagePlan {
  const compiled = buildStagePlan(rawPlan, nowMs, chatId);
  return casAdvanceStage(compiled, 0, "doing", "plan_review");
}

function buildStagePlan(
  rawPlan: VisualPlan,
  nowMs: number,
  chatId?: string,
): StagePlan {
  const plan = visualPlanSchema.parse(rawPlan);
  const ordered = topologicalOrderSteps(plan.taskDependencies);
  const stages = partitionStages(
    ordered,
    plan,
    compileWorkItems(plan, ordered, nowMs, chatId !== undefined),
  );
  if (chatId !== undefined) stages[0].approvalGate = "plan";
  const compiled = createStagePlan(
    {
      id: plan.planId,
      title: plan.visualDirection.headlineConcept.slice(0, 120),
      projectId: plan.projectId,
      createdBy: "agent",
      stages,
    },
    nowMs,
  );
  return chatId === undefined
    ? compiled
    : stagePlanSchema.parse({
        ...compiled,
        visual: { proposal: plan, chatId },
      });
}

export interface CompiledVisualPrompt {
  readonly positivePrompt: string;
  readonly negativePrompt: string;
  readonly textOverlayInstruction?: string;
}

export function compileVisualPlanPrompt(
  rawPlan: VisualPlan,
  options?: {
    targetFormat?: "natural_prose" | "comfy_weighted";
    conciseNaturalLanguage?: boolean;
  },
): CompiledVisualPrompt {
  const plan = visualPlanSchema.parse(rawPlan);
  const opticsClause = compileOpticsPrompt(plan.optics);
  const format = options?.targetFormat ?? "natural_prose";
  const concise = options?.conciseNaturalLanguage !== false;

  const subjectPercent = Math.round(
    ((plan.subjectPlacement.areaRatioRange[0] +
      plan.subjectPlacement.areaRatioRange[1]) /
      2) *
      100,
  );
  const whitespacePercent = Math.round(
    plan.compositionAndWhitespace.minWhitespaceRatio * 100,
  );
  const dna = visualPlanDnaNotes(plan)
    .map(({ preference }) => preference)
    .join(" ")
    .slice(0, 800);

  const coreClauses = [
    plan.visualDirection.headlineConcept,
    ...confirmedReferenceClauses(plan),
    `主体落位与占比：${plan.subjectPlacement.orientation}（画面占比约 ${subjectPercent}%）`,
    `构图与留白：${plan.compositionAndWhitespace.layoutArchetype}，预留至少 ${whitespacePercent}% 干净安全留白`,
    dna && `本次视觉规则：${dna}`,
    `商业光学：${opticsClause}`,
    `光线与材质：${plan.lightingMaterialColor.keyLight}，${plan.lightingMaterialColor.fillAndRimLight}，重点表现${plan.lightingMaterialColor.surfaceMaterialFocus}，${plan.lightingMaterialColor.backgroundCleanliness}`,
    plan.poseAndSpatialRelation
      ? `空间层次：${plan.poseAndSpatialRelation.spatialLayers}${plan.poseAndSpatialRelation.handProductContact ? `，握持交互：${plan.poseAndSpatialRelation.handProductContact}` : ""}`
      : undefined,
    !concise
      ? `硬性约束：${plan.hardConstraints.map((c) => c.rule).join("；")}`
      : undefined,
  ].filter((item): item is string => Boolean(item));

  const positivePrompt =
    format === "comfy_weighted"
      ? [
          `(${plan.visualDirection.headlineConcept}:1.15)`,
          ...confirmedReferenceClauses(plan),
          dna,
          opticsClause,
          plan.lightingMaterialColor.surfaceMaterialFocus,
          plan.lightingMaterialColor.keyLight,
          plan.lightingMaterialColor.backgroundCleanliness,
        ]
          .filter(Boolean)
          .join(", ")
      : coreClauses.join("；") + "。";

  const negativePrompt = [
    "变形结构",
    "错误组件数量",
    "透视扭曲",
    "廉价霓虹发光渐变",
    "杂乱背景",
    "伪随机乱码文字",
    "水印Logo串染",
  ].join(", ");

  const textOverlayInstruction =
    plan.compositionAndWhitespace.editableCopyBlocks > 0
      ? `预留 ${plan.compositionAndWhitespace.editableCopyBlocks} 处可编辑文字层安全区，禁止把品牌主文案直接渲染进背景像素。`
      : undefined;

  return {
    positivePrompt: positivePrompt.slice(0, 3800),
    negativePrompt,
    textOverlayInstruction,
  };
}

export function confirmedReferenceClauses(plan: VisualPlan): string[] {
  const confirmed = plan.assetBindings.confirmedInputs;
  if (!confirmed) return [];
  const product =
    confirmed.productBrief && `产品档案（仅主体）：${confirmed.productBrief}`;
  return [
    "按下列已确认用途应用各要点，仅在各自字段内生效。",
    ...(product ? [product] : []),
    ...confirmed.references.map(
      ({ role, feature }) =>
        `参考图仅影响${REFERENCE_USE_LABELS[role]}：${feature}`,
    ),
  ];
}

function escapeXmlAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Deterministically compiles spatial layout, subject placement, frozen masks,
 * and copy safe zones from VisualPlan into a clean SVG composition guide and
 * a valid `LayeredArtboard` (`src/domain/layeredSceneModel.ts`).
 */
export function compileVisualPlanToSvgGuide(
  rawPlan: VisualPlan,
  backgroundAssetRef = "asset-000000000000000000000000",
): {
  svg: string;
  viewBox: string;
  artboard: LayeredArtboard;
} {
  const plan = visualPlanSchema.parse(rawPlan);
  const { width, height } = plan.outputSpec;
  const toPx = (norm: {
    x: number;
    y: number;
    width: number;
    height: number;
  }) => ({
    x: Math.round(norm.x * width),
    y: Math.round(norm.y * height),
    w: Math.max(1, Math.round(norm.width * width)),
    h: Math.max(1, Math.round(norm.height * height)),
  });

  const subj = toPx(plan.subjectPlacement.frame);
  const safeRects = plan.compositionAndWhitespace.safeWhitespaceZones.map(toPx);
  const frozenRects = plan.preservedContent.frozenRegions.map(toPx);

  const svgElements: string[] = [
    `<rect x="0" y="0" width="${width}" height="${height}" fill="#141619"/>`,
    `<line x1="${Math.round(width / 3)}" y1="0" x2="${Math.round(width / 3)}" y2="${height}" stroke="#2B3038" stroke-dasharray="6 6"/>`,
    `<line x1="${Math.round((width * 2) / 3)}" y1="0" x2="${Math.round((width * 2) / 3)}" y2="${height}" stroke="#2B3038" stroke-dasharray="6 6"/>`,
    `<line x1="0" y1="${Math.round(height / 3)}" x2="${width}" y2="${Math.round(height / 3)}" stroke="#2B3038" stroke-dasharray="6 6"/>`,
    `<line x1="0" y1="${Math.round((height * 2) / 3)}" x2="${width}" y2="${Math.round((height * 2) / 3)}" stroke="#2B3038" stroke-dasharray="6 6"/>`,
    `<rect data-role="subject" x="${subj.x}" y="${subj.y}" width="${subj.w}" height="${subj.h}" rx="8" fill="#2563EB22" stroke="#3B82F6" stroke-width="3"/>`,
    `<text x="${subj.x + 12}" y="${subj.y + 28}" fill="#93C5FD" font-size="18" font-family="sans-serif">${escapeXmlAttr(`主体区 · ${plan.optics.lensMm}mm`)}</text>`,
  ];

  safeRects.forEach((zone, idx) => {
    svgElements.push(
      `<rect data-role="safe-whitespace" x="${zone.x}" y="${zone.y}" width="${zone.w}" height="${zone.h}" rx="6" fill="#10B9811A" stroke="#10B981" stroke-width="2" stroke-dasharray="8 4"/>`,
      `<text x="${zone.x + 10}" y="${zone.y + 24}" fill="#6EE7B7" font-size="15" font-family="sans-serif">留白/文案安全区 ${idx + 1}</text>`,
    );
  });

  frozenRects.forEach((zone, idx) => {
    svgElements.push(
      `<rect data-role="frozen-protection" x="${zone.x}" y="${zone.y}" width="${zone.w}" height="${zone.h}" fill="#F59E0B22" stroke="#F59E0B" stroke-width="2"/>`,
      `<text x="${zone.x + 10}" y="${zone.y + 24}" fill="#FCD34D" font-size="15" font-family="sans-serif">冻结保护区 ${idx + 1}</text>`,
    );
  });

  const viewBox = `0 0 ${width} ${height}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${width}" height="${height}">${svgElements.join("")}</svg>`;

  const vectorShapes = [
    {
      id: `${plan.planId}-shape-subject`,
      kind: "Rectangle" as const,
      frame: plan.subjectPlacement.frame,
      fill: "#3B82F640",
    },
    ...plan.compositionAndWhitespace.safeWhitespaceZones.map((frame, i) => ({
      id: `${plan.planId}-shape-safe-${i}`,
      kind: "Rectangle" as const,
      frame,
      fill: "#10B98133",
    })),
  ];

  const layers: LayeredSceneLayer[] = [
    {
      id: `${plan.planId}-bg`,
      kind: "Background",
      assetRef: plan.preservedContent.sourceAssetId ?? backgroundAssetRef,
      frame: { x: 0, y: 0, width: 1, height: 1 },
      locked: true,
      visible: true,
      opacity: 1,
    },
    {
      id: `${plan.planId}-guide-vector`,
      kind: "Vector",
      frame: { x: 0, y: 0, width: 1, height: 1 },
      locked: false,
      visible: true,
      opacity: 0.85,
      shapes: vectorShapes,
    },
  ];

  if (
    plan.compositionAndWhitespace.editableCopyBlocks > 0 &&
    plan.compositionAndWhitespace.safeWhitespaceZones.length > 0
  ) {
    const firstSafe = plan.compositionAndWhitespace.safeWhitespaceZones[0];
    layers.push({
      id: `${plan.planId}-editable-brand-copy`,
      kind: "EditableText",
      frame: firstSafe,
      locked: false,
      visible: true,
      opacity: 1,
      text: plan.visualDirection.headlineConcept.slice(0, 80),
      role: "brand_copy",
      typography: {
        fontFamily: "Inter",
        fontSize: Math.max(18, Math.round(height * 0.04)),
        fontWeight: 600,
        lineHeight: 1.3,
        letterSpacing: 0,
        align: "left",
        color: "#FFFFFF",
      },
    });
  }

  const artboard = layeredArtboardSchema.parse({
    id: `${plan.planId}-artboard`,
    width,
    height,
    layers,
    workflowAttachments: [],
  });

  return { svg, viewBox, artboard };
}
