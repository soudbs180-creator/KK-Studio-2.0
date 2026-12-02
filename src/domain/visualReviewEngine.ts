import {
  type NormalizedBounds,
  type ProductIdentityDigest,
  type VisualCheckStatus,
  type VisualHardCheckCategory,
  type VisualHardCheckFinding,
  type VisualPlan,
  type VisualRemediationAction,
  type VisualReviewReport,
  type VisualReviewVerdict,
  type VisualSoftScoreFinding,
  VISUAL_HARD_CHECK_CATEGORIES,
  normalizedBoundsSchema,
  visualReviewReportSchema,
} from "../../packages/creation-contracts/index.ts";
import { type ReviewComment, reviewCommentSchema } from "./reviewWorkflow.ts";
import { calculateContrastRatio } from "./uiAestheticGovernance.ts";

export interface UnmaskedPixelVerificationResult {
  readonly intact: boolean;
  readonly mutatedPixelCount: number;
  readonly maxChannelDelta: number;
  readonly leakedBounds?: NormalizedBounds;
}

/**
 * Deterministic RGBA diff verifying that pixels outside the editable mask (alpha === 0)
 * experienced zero unintended modifications during localized image editing.
 */
export function verifyUnmaskedPixelsUnchanged(params: {
  originalRgba: Uint8ClampedArray;
  editedRgba: Uint8ClampedArray;
  maskAlpha: Uint8Array;
  width: number;
  height: number;
  tolerancePerChannel?: number;
}): UnmaskedPixelVerificationResult {
  const { originalRgba, editedRgba, maskAlpha, width, height } = params;
  const tolerance = params.tolerancePerChannel ?? 0;
  if (
    !Number.isInteger(width) ||
    width <= 0 ||
    !Number.isInteger(height) ||
    height <= 0 ||
    originalRgba.length !== width * height * 4 ||
    editedRgba.length !== originalRgba.length ||
    maskAlpha.length !== width * height
  ) {
    throw new Error("UNMASKED_PIXEL_CHECK_DIMENSION_MISMATCH");
  }
  if (!Number.isInteger(tolerance) || tolerance < 0 || tolerance > 255) {
    throw new Error("UNMASKED_PIXEL_CHECK_INVALID_TOLERANCE");
  }

  let mutatedPixelCount = 0;
  let maxChannelDelta = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let i = 0; i < maskAlpha.length; i += 1) {
    if (maskAlpha[i] > 0) continue;
    const base = i * 4;
    let pixelMutated = false;
    for (let c = 0; c < 4; c += 1) {
      const delta = Math.abs(originalRgba[base + c] - editedRgba[base + c]);
      if (delta > maxChannelDelta) maxChannelDelta = delta;
      if (delta > tolerance) pixelMutated = true;
    }
    if (pixelMutated) {
      mutatedPixelCount += 1;
      const x = i % width;
      const y = Math.floor(i / width);
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  const leakedBounds =
    mutatedPixelCount > 0 && maxX >= minX && maxY >= minY
      ? {
          x: Number((minX / width).toFixed(4)),
          y: Number((minY / height).toFixed(4)),
          width: Number(
            Math.min(1 - minX / width, (maxX - minX + 1) / width).toFixed(4),
          ),
          height: Number(
            Math.min(1 - minY / height, (maxY - minY + 1) / height).toFixed(4),
          ),
        }
      : undefined;

  return {
    intact: mutatedPixelCount === 0,
    mutatedPixelCount,
    maxChannelDelta,
    leakedBounds,
  };
}

export interface VisionSemanticObservation {
  readonly category: VisualHardCheckCategory;
  readonly status: VisualCheckStatus;
  readonly confidence: number;
  readonly evidenceSummary: string;
  readonly region?: NormalizedBounds;
  readonly violatedRuleId?: string;
  readonly remediation?: VisualRemediationAction;
  readonly repairInstruction?: string;
}

export interface VisualReviewEvaluationInput {
  readonly reportId: string;
  readonly reviewedAt?: string;
  readonly plan: VisualPlan;
  readonly candidateAssetId: string;
  readonly candidateDimensions?: { width: number; height: number };
  readonly candidateSubjectFrame?: NormalizedBounds;
  readonly productDigest?: ProductIdentityDigest;
  readonly pixelPreservation?: UnmaskedPixelVerificationResult;
  readonly pixelReferenceAssetId?: string;
  readonly textLayerContrast?: { foregroundHex: string; backgroundHex: string };
  readonly visionObservations?: readonly VisionSemanticObservation[];
  readonly softScoreInputs?: Partial<
    Record<
      VisualSoftScoreFinding["category"],
      {
        score: number;
        confidence: number;
        rationale: string;
        suggestion?: string;
        relatedDnaRuleId?: string;
      }
    >
  >;
  /** Minimum model confidence required before trusting a passed semantic check. */
  readonly minReliableConfidence?: number;
}

function buildDeterministicHardChecks(
  input: VisualReviewEvaluationInput,
): VisualHardCheckFinding[] {
  const findings: VisualHardCheckFinding[] = [];
  const { plan, productDigest, pixelPreservation, candidateDimensions } = input;

  if (plan.reviewStandards.requireUnmaskedPixelZeroDiff) {
    const referenceAssetId =
      input.pixelReferenceAssetId ?? plan.preservedContent.sourceAssetId;
    if (!pixelPreservation) {
      findings.push({
        id: "hard.unmasked-preservation",
        category: "unmasked_content_preservation",
        status: "unverified",
        violatedRuleId: "rule.freeze-unmasked-pixels",
        referenceAssetId,
        evidenceSummary:
          "局部编辑任务要求校验非修改区零漂移，但尚未提供原图与结果图的 RGBA 比对回执。",
        confidence: 1,
        remediation: "restore_protected_pixels",
        requiresHumanJudgment: true,
      });
    } else {
      const intact =
        pixelPreservation.intact &&
        pixelPreservation.mutatedPixelCount === 0 &&
        pixelPreservation.maxChannelDelta === 0;
      findings.push({
        id: "hard.unmasked-preservation",
        category: "unmasked_content_preservation",
        status: intact ? "passed" : "failed",
        region: pixelPreservation.leakedBounds,
        violatedRuleId: "rule.freeze-unmasked-pixels",
        referenceAssetId,
        evidenceSummary: intact
          ? "确定性像素比对确认：掩码区域外 RGBA 0 像素变化。"
          : `非掩码保护区的最大通道偏差为 ${pixelPreservation.maxChannelDelta}，不满足零差要求。`,
        confidence: 1,
        remediation: intact ? "none" : "restore_protected_pixels",
        repairInstruction: intact
          ? undefined
          : "使用原图 RGBA 逐字节回贴非掩码保护区域。",
        requiresHumanJudgment: false,
      });
    }
  }

  const subject = normalizedBoundsSchema.safeParse(input.candidateSubjectFrame);
  if (
    productDigest &&
    candidateDimensions &&
    subject.success &&
    Number.isInteger(candidateDimensions.width) &&
    candidateDimensions.width > 0 &&
    Number.isInteger(candidateDimensions.height) &&
    candidateDimensions.height > 0 &&
    plan.complexity !== "localized_edit"
  ) {
    const [minRatio, maxRatio] = productDigest.aspectRatioRange;
    const subjFrame = subject.data;
    const renderedSubjectAspect =
      (subjFrame.width * candidateDimensions.width) /
      Math.max(1, subjFrame.height * candidateDimensions.height);
    const inBounds =
      renderedSubjectAspect >= minRatio * 0.85 &&
      renderedSubjectAspect <= maxRatio * 1.15;
    findings.push({
      id: "hard.product-proportion",
      category: "product_proportion_geometry",
      status: inBounds ? "passed" : "failed",
      region: subjFrame,
      violatedRuleId: `product.${productDigest.productId}.aspect-ratio`,
      referenceAssetId: productDigest.primaryReferenceAssetIds[0],
      evidenceSummary: inBounds
        ? `主体几何宽高比 (${renderedSubjectAspect.toFixed(2)}) 符合产品档案约束 [${minRatio}, ${maxRatio}]。`
        : `主体几何宽高比 (${renderedSubjectAspect.toFixed(2)}) 偏离产品标准比例区间 [${minRatio}, ${maxRatio}]。`,
      confidence: 0.95,
      remediation: inBounds ? "none" : "switch_svg_control",
      repairInstruction: inBounds
        ? undefined
        : "使用产品标准比例的 SVG 构图框或前景参考层重新约束宽高比。",
      requiresHumanJudgment: false,
    });
  }

  if (input.textLayerContrast) {
    const contrast = calculateContrastRatio(
      input.textLayerContrast.foregroundHex,
      input.textLayerContrast.backgroundHex,
    );
    const readable = contrast >= 4.5;
    findings.push({
      id: "hard.copy-readability",
      category: "requirement_fulfillment",
      status: readable ? "passed" : "failed",
      violatedRuleId: "sys.brand-copy-contrast",
      evidenceSummary: readable
        ? `可编辑文案层对比度 ${contrast}:1 达标（≥ 4.5:1）。`
        : `可编辑文案层对比度仅 ${contrast}:1，低于商业可读性下限 4.5:1。`,
      confidence: 1,
      remediation: readable ? "none" : "replace_editable_text_layer",
      repairInstruction: readable
        ? undefined
        : "调整文字层明度或更换留白区底色以保证 WCAG AA 对比度。",
      requiresHumanJudgment: false,
    });
  }

  return findings;
}

const constraintCategories = {
  product_identity: "product_identity_consistency",
  component_structure: "component_count_and_topology",
  proportion_geometry: "product_proportion_geometry",
  protected_region: "unmasked_content_preservation",
  copy_layer_policy: "requirement_fulfillment",
  human_ergonomics: "human_pose_and_product_usage",
  user_mandate: "requirement_fulfillment",
} as const satisfies Record<
  VisualPlan["hardConstraints"][number]["category"],
  VisualHardCheckCategory
>;

function addMissingHardChecks(
  findings: VisualHardCheckFinding[],
  plan: VisualPlan,
): void {
  const missing = (
    id: string,
    category: VisualHardCheckCategory,
    violatedRuleId: string,
    evidenceSummary: string,
  ) => {
    findings.push({
      id,
      category,
      violatedRuleId,
      evidenceSummary,
      status: "unverified",
      confidence: 0,
      remediation: "human_takeover",
      requiresHumanJudgment: true,
    });
  };
  for (const [index, rule] of plan.hardConstraints.entries()) {
    const category = constraintCategories[rule.category];
    if (
      findings.some(
        (finding) =>
          finding.category === category && finding.violatedRuleId === rule.id,
      )
    )
      continue;
    missing(
      `hard.missing-rule-${index + 1}`,
      category,
      rule.id,
      `缺少对计划规则「${rule.rule}」的独立证据。`.slice(0, 400),
    );
  }
  for (const [
    index,
    required,
  ] of plan.reviewStandards.requiredHardCheckCategories.entries()) {
    const category =
      VISUAL_HARD_CHECK_CATEGORIES.find((value) => value === required) ??
      Object.entries(constraintCategories).find(
        ([alias]) => alias === required,
      )?.[1];
    if (category && findings.some((finding) => finding.category === category))
      continue;
    missing(
      `hard.missing-category-${index + 1}`,
      category ?? "requirement_fulfillment",
      `review.required-${index + 1}`,
      `计划要求核验「${required}」，当前没有可验证的证据。`,
    );
  }
}

function mergeSemanticHardChecks(
  deterministic: readonly VisualHardCheckFinding[],
  input: VisualReviewEvaluationInput,
): VisualHardCheckFinding[] {
  const minConf = input.minReliableConfidence ?? 0.72;
  const result = [...deterministic];
  const covered = new Set(result.map((f) => f.category));
  const observations = input.visionObservations ?? [];

  observations.forEach((obs, idx) => {
    const lowConfidence = obs.confidence < minConf;
    const effectiveStatus: VisualCheckStatus =
      obs.status === "passed" && lowConfidence ? "unverified" : obs.status;
    covered.add(obs.category);
    result.push({
      id: `hard.vision-${idx + 1}-${obs.category}`,
      category: obs.category,
      status: effectiveStatus,
      region: obs.region,
      violatedRuleId: obs.violatedRuleId ?? `review.category.${obs.category}`,
      referenceAssetId: input.productDigest?.primaryReferenceAssetIds[0],
      evidenceSummary:
        obs.status === "passed" && lowConfidence
          ? `模型置信度 (${obs.confidence.toFixed(2)} < ${minConf}) 不足以可靠确认该细节，标记为未验证：${obs.evidenceSummary}`.slice(
              0,
              400,
            )
          : obs.evidenceSummary,
      confidence: obs.confidence,
      remediation:
        effectiveStatus === "failed"
          ? (obs.remediation ?? "localized_inpaint")
          : effectiveStatus === "unverified"
            ? "human_takeover"
            : "none",
      repairInstruction: obs.repairInstruction,
      requiresHumanJudgment: effectiveStatus === "unverified",
    });
  });

  if (input.productDigest && !covered.has("product_identity_consistency")) {
    result.push({
      id: "hard.product-identity-unverified",
      category: "product_identity_consistency",
      status: "unverified",
      violatedRuleId: `product.${input.productDigest.productId}.identity`,
      referenceAssetId: input.productDigest.primaryReferenceAssetIds[0],
      evidenceSummary:
        "未注入多模态视觉核验结果，无法自动确认产品微观身份与丝印细节，已诚实标记为未验证。",
      confidence: 0,
      remediation: "human_takeover",
      requiresHumanJudgment: true,
    });
  }

  addMissingHardChecks(result, input.plan);
  return result;
}

function buildSoftScores(input: VisualReviewEvaluationInput): {
  scores: VisualSoftScoreFinding[];
  overall: number;
} {
  const categories: readonly VisualSoftScoreFinding["category"][] = [
    "composition_and_whitespace",
    "material_and_lighting_realism",
    "brand_style_consistency",
    "visual_dna_alignment",
  ];
  const minSoft = input.plan.reviewStandards.minSoftAestheticScore;
  const minConfidence = input.minReliableConfidence ?? 0.72;
  const scores: VisualSoftScoreFinding[] = categories.map((category) => {
    const provided = input.softScoreInputs?.[category];
    if (!provided || provided.confidence < minConfidence) {
      return {
        category,
        score: 0,
        status: "unverified",
        rationale: "缺少可信的审美评分，等待补充证据或人工审阅。",
        confidence: provided?.confidence ?? 0,
      };
    }
    return {
      category,
      score: provided.score,
      status: provided.score >= minSoft ? "passed" : "needs_polish",
      relatedDnaRuleId: provided.relatedDnaRuleId,
      rationale: provided.rationale,
      confidence: provided.confidence,
      suggestion: provided.suggestion,
    };
  });

  const verified = scores.filter((score) => score.status !== "unverified");
  const overall = verified.length
    ? Number(
        (
          verified.reduce((acc, s) => acc + s.score, 0) / verified.length
        ).toFixed(4),
      )
    : 0;
  return { scores, overall };
}

function decideVerdict(
  hardChecks: readonly VisualHardCheckFinding[],
  softScores: readonly VisualSoftScoreFinding[],
  overallSoftScore: number,
  minSoftScore: number,
): { verdict: VisualReviewVerdict; requiresHuman: boolean } {
  const failedHard = hardChecks.filter((c) => c.status === "failed");
  const unverifiedHard = hardChecks.filter((c) => c.status === "unverified");
  const requiresHuman =
    unverifiedHard.length > 0 ||
    hardChecks.some((c) => c.requiresHumanJudgment) ||
    softScores.some((score) => score.status === "unverified");

  if (failedHard.length > 0) {
    const needsFullReplan = failedHard.some(
      (f) =>
        f.remediation === "replan_optics_or_pose" ||
        f.remediation === "switch_svg_control",
    );
    return {
      verdict: needsFullReplan ? "rejected_replan" : "needs_targeted_repair",
      requiresHuman,
    };
  }
  if (requiresHuman) {
    return { verdict: "requires_human_review", requiresHuman: true };
  }
  if (overallSoftScore < minSoftScore) {
    return { verdict: "needs_targeted_repair", requiresHuman };
  }
  return { verdict: "approved", requiresHuman };
}

/**
 * Independent Visual Quality Review Engine:
 * Enforces strict separation between Hard Product/Content Constraints (one-vote veto)
 * and Soft Aesthetic Evaluation, and marks uncertain details `unverified` instead of faking passes.
 */
export function evaluateVisualReview(
  input: VisualReviewEvaluationInput,
): VisualReviewReport {
  const minConfidence = input.minReliableConfidence ?? 0.72;
  if (!Number.isFinite(minConfidence) || minConfidence < 0 || minConfidence > 1)
    throw new Error("VISUAL_REVIEW_INVALID_CONFIDENCE_THRESHOLD");
  const deterministic = buildDeterministicHardChecks(input);
  const hardChecks = mergeSemanticHardChecks(deterministic, input);
  const { scores: softScores, overall } = buildSoftScores(input);
  const { verdict, requiresHuman } = decideVerdict(
    hardChecks,
    softScores,
    overall,
    input.plan.reviewStandards.minSoftAestheticScore,
  );

  const failedCount = hardChecks.filter((c) => c.status === "failed").length;
  const unverifiedCount = hardChecks.filter(
    (c) => c.status === "unverified",
  ).length;

  const summary =
    verdict === "approved"
      ? `独立视觉审核通过：${hardChecks.length} 项硬约束全部达标，综合审美评分 ${(overall * 100).toFixed(0)} 分。`
      : failedCount > 0
        ? `独立视觉审核拦截：发现 ${failedCount} 项硬性产品/内容问题（综合审美 ${(overall * 100).toFixed(0)} 分不能抵消硬伤），建议执行局部修复或控图重排。`
        : unverifiedCount > 0
          ? `存在 ${unverifiedCount} 项低置信/缺角度未验证细节，已保留证据提请人工确认。`
          : requiresHuman
            ? "硬性约束未见失败，部分审美指标缺少可靠评分，等待补证或人工确认。"
            : `硬性约束通过，但综合审美评分 ${(overall * 100).toFixed(0)} 分低于目标阈值，建议微调构图光影。`;

  const priority = { failed: 0, unverified: 1, passed: 2 } as const;
  const reportedChecks = [...hardChecks]
    .sort((a, b) => priority[a.status] - priority[b.status])
    .slice(0, 32);

  return visualReviewReportSchema.parse({
    schemaVersion: 1,
    reportId: input.reportId,
    planId: input.plan.planId,
    candidateAssetId: input.candidateAssetId,
    reviewedAt: input.reviewedAt ?? new Date().toISOString(),
    verdict,
    hardChecks: reportedChecks,
    softScores,
    overallSoftScore: overall,
    requiresHumanJudgment: requiresHuman,
    summary,
  });
}

/**
 * Projects localized VisualReviewReport findings directly into KK Design's
 * existing `ReviewComment` schema (`src/domain/reviewWorkflow.ts`) for canvas pin rendering.
 */
export function projectReviewFindingsToCanvasComments(
  report: VisualReviewReport,
  sourceTaskId: string,
  createdAtMs = Date.now(),
): ReviewComment[] {
  return report.hardChecks
    .filter((f) => f.status !== "passed")
    .map((finding, idx) =>
      reviewCommentSchema.parse({
        id: `${report.reportId}-pin-${idx + 1}`,
        sourceTaskId,
        assetId: report.candidateAssetId,
        content: `[${finding.status === "failed" ? "硬性拦截" : "待人工核验"}] ${finding.evidenceSummary}${finding.repairInstruction ? ` · 建议：${finding.repairInstruction}` : ""}`,
        region: finding.region,
        regionLabel: finding.category.slice(0, 60),
        assignee: "reviewer",
        status: "open",
        createdAt: createdAtMs,
      }),
    );
}
