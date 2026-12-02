import {
  ASSET_EVALUATION_DIMENSIONS,
  assetEvaluationRecordSchema,
  assetStoreRecordRefSchema,
  knowledgeStoreRuleSchema,
  referenceAestheticAnalysisSchema,
  type AssetDimensionRating,
  type AssetEvaluationDimension,
  type AssetEvaluationRecord,
  type AssetStoreRecordRef,
  type KnowledgeRuleLayer,
  type KnowledgeStoreRule,
  type ReferenceAestheticAnalysis,
} from "../../packages/creation-contracts/index.ts";

export interface KnowledgeDistillationResult {
  readonly positiveRules: KnowledgeStoreRule[];
  readonly negativeGuardrails: KnowledgeStoreRule[];
  readonly derivedSvgGuide: string;
  readonly lineage: {
    readonly assetId: string;
    readonly evaluationId: string;
    readonly analysisId: string;
    readonly ruleIds: string[];
  };
  readonly blockedReason?: string;
}

const DIMENSION_TITLES: Readonly<Record<AssetEvaluationDimension, string>> = {
  composition: "构图与留白方法",
  color: "主辅强调色阶法则",
  material: "材质微观表现法",
  lighting: "光源与明暗对比法",
  typography: "文字视觉层级规范",
  product_structure: "产品结构几何表现",
  interaction: "交互与人机表现",
  feature_expression: "卖点与功能特效表达",
};

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function summarizeDimensionMethod(
  dim: AssetEvaluationDimension,
  analysis: ReferenceAestheticAnalysis,
): string {
  switch (dim) {
    case "composition":
      return `${analysis.overallComposition}；主体占比 ${Math.round(analysis.subjectAreaRatio * 100)}%，留白 ${Math.round(analysis.whitespaceRatio * 100)}%，层次：前(${analysis.depthLayers.foreground}) / 中(${analysis.depthLayers.midground}) / 后(${analysis.depthLayers.background})。`;
    case "color":
      return `主色 ${analysis.colorSystem.primary} / 辅色 ${analysis.colorSystem.secondary} / 强调色 ${analysis.colorSystem.accent}。`;
    case "material":
      return analysis.materialExpression;
    case "lighting":
      return `${analysis.lightingDirectionAndContrast}（视角：${analysis.cameraPerspective}；${analysis.focalLengthAndDepth}）。`;
    case "typography":
      return `${analysis.typographyHierarchy}；图标：${analysis.iconStyle}。`;
    case "product_structure":
      return `禁止直接复制参考图中的原产品结构（原类目：${analysis.sourceCategory}），仅复用视点与比例边界。`;
    case "interaction":
      return `空间连续性：${analysis.spatialContinuity}；特写拆解：${analysis.closeupAndDisassemblyMethod}。`;
    case "feature_expression":
      return `卖点表达：${analysis.sellingPointMethod}；功能表现：${analysis.featureEffectsMethod}。`;
  }
}

/**
 * Generates an editable structural SVG composition guide (geometry, focal point,
 * depth layers, and safe whitespace) without tracing photo pixels.
 */
export function compileDistilledCompositionSvg(
  rawAnalysis: ReferenceAestheticAnalysis,
  width = 1000,
  height = 1000,
): string {
  const analysis = referenceAestheticAnalysisSchema.parse(rawAnalysis);
  const sx = Math.round(analysis.subjectBounds.x * width);
  const sy = Math.round(analysis.subjectBounds.y * height);
  const sw = Math.round(analysis.subjectBounds.width * width);
  const sh = Math.round(analysis.subjectBounds.height * height);
  const fx = Math.round(analysis.visualFocalPoint.x * width);
  const fy = Math.round(analysis.visualFocalPoint.y * height);

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" data-kk-role="composition-guide" data-analysis-id="${escapeXml(analysis.analysisId)}">`,
    `  <rect id="bg-layer" x="0" y="0" width="${width}" height="${height}" fill="${escapeXml(analysis.colorSystem.primary)}" fill-opacity="0.12" />`,
    `  <rect id="whitespace-safe-zone" x="${Math.round(width * 0.06)}" y="${Math.round(height * 0.06)}" width="${Math.round(width * 0.88)}" height="${Math.round(height * 0.16)}" fill="none" stroke="${escapeXml(analysis.colorSystem.secondary)}" stroke-dasharray="8 6" stroke-width="2" />`,
    `  <rect id="subject-bounds" x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="12" fill="${escapeXml(analysis.colorSystem.accent)}" fill-opacity="0.16" stroke="${escapeXml(analysis.colorSystem.accent)}" stroke-width="3" />`,
    `  <circle id="visual-focal-point" cx="${fx}" cy="${fy}" r="14" fill="${escapeXml(analysis.colorSystem.accent)}" />`,
    `  <text x="${sx}" y="${Math.max(28, sy - 10)}" font-size="20" fill="#161616">主体区 (${Math.round(analysis.subjectAreaRatio * 100)}%) · ${escapeXml(analysis.overallComposition)}</text>`,
    `</svg>`,
  ].join("\n");
}

function classifyEvaluatedDimensions(evaluation: AssetEvaluationRecord): {
  readonly positive: AssetDimensionRating[];
  readonly negative: AssetDimensionRating[];
} {
  if (evaluation.overallRating === "exemplar") {
    const map = new Map(evaluation.dimensions.map((d) => [d.dimension, d]));
    const positive: AssetDimensionRating[] = [];
    const negative: AssetDimensionRating[] = [];
    for (const dim of ASSET_EVALUATION_DIMENSIONS) {
      const explicit = map.get(dim);
      if (
        explicit?.rating === "flawed" ||
        explicit?.rating === "negative_exemplar"
      ) {
        negative.push(explicit);
      } else {
        positive.push(explicit ?? { dimension: dim, rating: "exemplar" });
      }
    }
    return { positive, negative };
  }
  return {
    positive: evaluation.dimensions.filter((d) => d.rating === "exemplar"),
    negative: evaluation.dimensions.filter(
      (d) => d.rating === "flawed" || d.rating === "negative_exemplar",
    ),
  };
}

/**
 * Enforces anti-mislearning rules: uploaded, AI-generated, or merely liked assets
 * never enter positive aesthetic knowledge without explicit exemplar/partial confirmation.
 */
export function canLearnPositiveKnowledge(evaluation: AssetEvaluationRecord): {
  readonly allowed: boolean;
  readonly reason: string;
} {
  if (!evaluation.confirmedByUser) {
    return {
      allowed: false,
      reason: "未经用户确认的评价结果不得自动进入长期正向审美规则。",
    };
  }
  if (
    evaluation.overallRating === "exemplar" ||
    evaluation.overallRating === "partial_exemplar"
  ) {
    return { allowed: true, reason: "已获用户确认的优秀或部分优秀范例。" };
  }
  return {
    allowed: false,
    reason: `当前评价为 ${evaluation.overallRating}，仅收藏、点赞、上传或生成不能作为正向设计规律学习。`,
  };
}

/**
 * Distills category-decoupled positive design methods and isolated negative guardrails
 * while preserving full traceable lineage back to asset, evaluation, and analysis IDs.
 */
export function distillKnowledgeFromEvaluatedAsset(input: {
  readonly assetRef: AssetStoreRecordRef;
  readonly evaluation: AssetEvaluationRecord;
  readonly analysis: ReferenceAestheticAnalysis;
  readonly targetLayer?: KnowledgeRuleLayer;
  readonly nowIso?: string;
}): KnowledgeDistillationResult {
  const assetRef = assetStoreRecordRefSchema.parse(input.assetRef);
  const evaluation = assetEvaluationRecordSchema.parse(input.evaluation);
  const analysis = referenceAestheticAnalysisSchema.parse(input.analysis);
  if (
    evaluation.assetId !== assetRef.assetId ||
    analysis.assetId !== assetRef.assetId
  )
    throw new Error("评价、分析与素材原件身份不一致。");
  const nowIso = input.nowIso ?? "2026-12-01T00:00:00.000Z";
  const layer = input.targetLayer ?? "style_method";
  const derivedSvgGuide = compileDistilledCompositionSvg(analysis);

  const positiveRules: KnowledgeStoreRule[] = [];
  const negativeGuardrails: KnowledgeStoreRule[] = [];
  const { positive, negative } = classifyEvaluatedDimensions(evaluation);
  const positiveGate = canLearnPositiveKnowledge(evaluation);

  if (positiveGate.allowed) {
    for (const item of positive) {
      // Never transfer product_structure from a foreign reference product as a positive template.
      if (item.dimension === "product_structure") continue;
      positiveRules.push(
        knowledgeStoreRuleSchema.parse({
          ruleId: `know.${analysis.analysisId}.${item.dimension}`,
          kind: "positive_method",
          layer,
          title: `${DIMENSION_TITLES[item.dimension]}（源自 ${analysis.sourceCategory}）`,
          methodStatement: `${summarizeDimensionMethod(item.dimension, analysis)}${item.note ? ` 补充：${item.note}` : ""}`,
          applicableCategories: analysis.transferableCategories,
          coveredDimensions: [item.dimension],
          sourceAssetId: assetRef.assetId,
          sourceEvaluationId: evaluation.evaluationId,
          sourceAnalysisId: analysis.analysisId,
          version: 1,
          revoked: false,
          createdAt: nowIso,
        }),
      );
    }
  }

  for (const neg of negative) {
    negativeGuardrails.push(
      knowledgeStoreRuleSchema.parse({
        ruleId: `guard.${analysis.analysisId}.${neg.dimension}`,
        kind: "negative_guardrail",
        layer: "universal_design",
        title: `验收禁区：${DIMENSION_TITLES[neg.dimension]}`,
        methodStatement:
          neg.note ??
          `参考资产 ${assetRef.assetId} 在 ${neg.dimension} 维度存在缺陷，禁止复用该维特征。`,
        applicableCategories: [],
        coveredDimensions: [neg.dimension],
        sourceAssetId: assetRef.assetId,
        sourceEvaluationId: evaluation.evaluationId,
        sourceAnalysisId: analysis.analysisId,
        version: 1,
        revoked: false,
        createdAt: nowIso,
      }),
    );
  }

  for (let i = 0; i < evaluation.failureReasons.length; i += 1) {
    negativeGuardrails.push(
      knowledgeStoreRuleSchema.parse({
        ruleId: `guard.${evaluation.evaluationId}.fail_${i + 1}`,
        kind: "negative_guardrail",
        layer: "universal_design",
        title: "失败原因验收守卫",
        methodStatement: evaluation.failureReasons[i],
        applicableCategories: [],
        coveredDimensions: ["product_structure"],
        sourceAssetId: assetRef.assetId,
        sourceEvaluationId: evaluation.evaluationId,
        sourceAnalysisId: analysis.analysisId,
        version: 1,
        revoked: false,
        createdAt: nowIso,
      }),
    );
  }

  return {
    positiveRules,
    negativeGuardrails,
    derivedSvgGuide,
    lineage: {
      assetId: assetRef.assetId,
      evaluationId: evaluation.evaluationId,
      analysisId: analysis.analysisId,
      ruleIds: [...positiveRules, ...negativeGuardrails].map((r) => r.ruleId),
    },
    ...(positiveGate.allowed ? {} : { blockedReason: positiveGate.reason }),
  };
}

export function revokeKnowledgeByAsset(
  rules: readonly KnowledgeStoreRule[],
  assetId: string,
): KnowledgeStoreRule[] {
  return rules.map((rule) =>
    rule.sourceAssetId === assetId
      ? { ...rule, revoked: true, version: rule.version + 1 }
      : rule,
  );
}

/**
 * Retrieves transferable design methods across product categories (e.g. automotive
 * lighting/drama applied to consumer electronics).
 */
export function findSimilarAestheticMethods(
  rules: readonly KnowledgeStoreRule[],
  targetCategory: string,
  desiredDimensions?: readonly AssetEvaluationDimension[],
): KnowledgeStoreRule[] {
  const dimSet = desiredDimensions ? new Set(desiredDimensions) : null;
  return rules.filter((rule) => {
    if (rule.revoked || rule.kind !== "positive_method") return false;
    const categoryMatch =
      rule.applicableCategories.includes("*") ||
      rule.applicableCategories.includes(targetCategory);
    if (!categoryMatch) return false;
    if (!dimSet) return true;
    return rule.coveredDimensions.some((d) => dimSet.has(d));
  });
}
