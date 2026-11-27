import { z } from "zod";

/**
 * W2 参考图构图/色彩/留白多维诊断与产品替换分流契约（纯逻辑层）。
 *
 * 边界：
 * - 零 DOM / 零 IO / 零模型回复硬编码。视觉结论只能由外部注入的
 *   ReferenceVisionAnalyzerPort 产生，且一律先过严格 Zod 契约才可消费。
 * - 品牌主文案绝不烤进 AI 像素，默认产出 editable_text_layer 指令供 S2 叠加。
 * - 标黄只以 severity/highlight 语义表达，本层不写任何颜色值或 UI 数值。
 */

const ratio = z.number().finite().min(0).max(1);
const shortText = z.string().trim().min(1).max(200);

export const referenceVerdictSchema = z.enum([
  "suitable",
  "cautious",
  "rejected",
]);
export type ReferenceVerdict = z.infer<typeof referenceVerdictSchema>;

export const referenceRemediationSchema = z.enum([
  "none",
  "outpaint_top_15",
  "outpaint_expand",
  "manual_crop",
]);
export type ReferenceRemediation = z.infer<typeof referenceRemediationSchema>;

/** 唯一合法策略：拒绝把品牌主文案烤进 AI 像素。 */
export const textOverlayStrategySchema = z.literal("editable_text_layer");
export type TextOverlayStrategy = z.infer<typeof textOverlayStrategySchema>;

export const referenceCritiqueReportSchema = z
  .object({
    referenceId: z.string().trim().min(1).max(120),
    compositionScore: ratio,
    colorContrastScore: ratio,
    safeWhitespaceRatio: ratio,
    whitespaceEnoughForCopy: z.boolean(),
    styleFitScore: ratio,
    verdict: referenceVerdictSchema,
    strengths: z.array(shortText).max(32),
    risks: z.array(shortText).max(32),
    recommendedRemediation: referenceRemediationSchema.optional(),
    textOverlayStrategy: textOverlayStrategySchema,
  })
  .strict();
export type ReferenceCritiqueReport = z.infer<
  typeof referenceCritiqueReportSchema
>;

export const referenceReplacementBriefSchema = z
  .object({
    requiredCopyBlocks: z.number().int().min(1).max(64),
    minSafeWhitespaceRatio: ratio,
    minCompositionScore: ratio,
    minColorContrastScore: ratio,
    minStyleFitScore: ratio,
  })
  .strict();
export type ReferenceReplacementBrief = z.infer<
  typeof referenceReplacementBriefSchema
>;

export const DEFAULT_REFERENCE_REPLACEMENT_BRIEF: ReferenceReplacementBrief = {
  requiredCopyBlocks: 1,
  minSafeWhitespaceRatio: 0.25,
  minCompositionScore: 0.7,
  minColorContrastScore: 0.65,
  minStyleFitScore: 0.7,
};

export const BRAND_COPY_BURN_IN_POLICY = {
  prohibited: true,
  strategy: "editable_text_layer",
  targetStage: "S2",
} as const;

export interface TextOverlayInstruction {
  strategy: "editable_text_layer";
  targetStage: "S2";
  burnInBrandCopy: false;
  requiredCopyBlocks: number;
  note: string;
}

export function buildTextOverlayInstruction(
  brief: ReferenceReplacementBrief,
): TextOverlayInstruction {
  return {
    strategy: "editable_text_layer",
    targetStage: "S2",
    burnInBrandCopy: false,
    requiredCopyBlocks: brief.requiredCopyBlocks,
    note: "品牌主文案仅以可编辑文本层在 S2 叠加，禁止烤进 AI 像素。",
  };
}

export type ReferenceEvaluationReason =
  | "all_thresholds_met"
  | "insufficient_copy_whitespace"
  | "low_safe_whitespace_ratio"
  | "low_composition_score"
  | "low_color_contrast_score"
  | "low_style_fit_score"
  | "cautious_verdict"
  | "viewpoint_hard_fail"
  | "report_recommends_remediation";

export type SingleReferenceDecision =
  "pass_direct_replace" | "warn_outpaint_margin";

export interface ReferenceWarning {
  severity: "warning";
  highlight: true;
  message: string;
}

export interface SingleReferenceEvaluation {
  referenceId: string;
  decision: SingleReferenceDecision;
  /** 只有 pass_direct_replace 才允许产品无缝替换。 */
  directReplaceApproved: boolean;
  reasons: ReferenceEvaluationReason[];
  remediation: ReferenceRemediation;
  warning: ReferenceWarning | null;
  textOverlay: TextOverlayInstruction;
}

const REASON_LABELS: Record<
  Exclude<ReferenceEvaluationReason, "all_thresholds_met">,
  string
> = {
  insufficient_copy_whitespace: "缺少品牌文案安全留白",
  low_safe_whitespace_ratio: "安全留白比例不足",
  low_composition_score: "构图评分不足",
  low_color_contrast_score: "色彩对比评分不足",
  low_style_fit_score: "风格契合评分不足",
  cautious_verdict: "视觉结论为谨慎可用",
  viewpoint_hard_fail: "视角/主体硬伤",
  report_recommends_remediation: "视觉结论自带补救建议",
};

const REMEDIATION_LABELS: Record<ReferenceRemediation, string> = {
  none: "无需补救",
  outpaint_top_15: "外扩顶部 15% 安全留白",
  outpaint_expand: "整体外扩安全留白",
  manual_crop: "人工裁切或换图（视角/构图硬伤不可自动补救）",
};

/** 硬伤优先于报告自带建议，避免用外扩掩盖视角问题。 */
function resolveRemediation(
  report: ReferenceCritiqueReport,
  reasons: readonly ReferenceEvaluationReason[],
): ReferenceRemediation {
  const has = (reason: ReferenceEvaluationReason) => reasons.includes(reason);
  if (has("viewpoint_hard_fail")) return "manual_crop";
  if (has("insufficient_copy_whitespace")) return "outpaint_top_15";
  if (report.recommendedRemediation && report.recommendedRemediation !== "none")
    return report.recommendedRemediation;
  if (has("low_safe_whitespace_ratio")) return "outpaint_expand";
  if (has("low_composition_score") || has("cautious_verdict"))
    return "manual_crop";
  return "outpaint_expand";
}

function buildWarning(
  reasons: readonly ReferenceEvaluationReason[],
  remediation: ReferenceRemediation,
): ReferenceWarning {
  const labels = reasons.map((reason) =>
    reason === "all_thresholds_met" ? "综合达标" : REASON_LABELS[reason],
  );
  return {
    severity: "warning",
    highlight: true,
    message: `参考图未达标（${labels.join("、")}）；建议补救：${REMEDIATION_LABELS[remediation]}。品牌主文案不得烤进 AI 像素，须由 S2 以可编辑文本层叠加，且需用户确认后才执行替换。`,
  };
}

/**
 * 综合达标自动放行产品无缝替换；缺少文案留白、视角硬伤或任一评分不足时
 * 一律返回 warn_outpaint_margin（不放行）并附标黄补救建议。
 */
export function evaluateSingleReference(
  rawReport: unknown,
  rawBrief: unknown = DEFAULT_REFERENCE_REPLACEMENT_BRIEF,
): SingleReferenceEvaluation {
  const report = referenceCritiqueReportSchema.parse(rawReport);
  const brief = referenceReplacementBriefSchema.parse(rawBrief);
  const reasons: ReferenceEvaluationReason[] = [];
  if (!report.whitespaceEnoughForCopy)
    reasons.push("insufficient_copy_whitespace");
  if (report.safeWhitespaceRatio < brief.minSafeWhitespaceRatio)
    reasons.push("low_safe_whitespace_ratio");
  if (report.compositionScore < brief.minCompositionScore)
    reasons.push("low_composition_score");
  if (report.colorContrastScore < brief.minColorContrastScore)
    reasons.push("low_color_contrast_score");
  if (report.styleFitScore < brief.minStyleFitScore)
    reasons.push("low_style_fit_score");
  if (report.verdict === "cautious") reasons.push("cautious_verdict");
  if (report.verdict === "rejected") reasons.push("viewpoint_hard_fail");
  if (report.recommendedRemediation && report.recommendedRemediation !== "none")
    reasons.push("report_recommends_remediation");

  const pass = reasons.length === 0;
  const remediation = pass ? "none" : resolveRemediation(report, reasons);
  return {
    referenceId: report.referenceId,
    decision: pass ? "pass_direct_replace" : "warn_outpaint_margin",
    directReplaceApproved: pass,
    reasons: pass ? ["all_thresholds_met"] : reasons,
    remediation,
    warning: pass ? null : buildWarning(reasons, remediation),
    textOverlay: buildTextOverlayInstruction(brief),
  };
}

export type ReferenceGrade = "A" | "B" | "C";

export interface ReferenceMatrixEntry {
  referenceId: string;
  report: ReferenceCritiqueReport;
  evaluation: SingleReferenceEvaluation;
  grade: ReferenceGrade;
  score: number;
  rank: number;
}

export interface ReferenceCritiqueMatrix {
  entries: ReferenceMatrixEntry[];
  recommendedOrder: string[];
  recommendedIds: string[];
  /** 矩阵只是候选，必须经用户确认才可输出可执行替代清单。 */
  requiresUserConfirmation: true;
  brief: ReferenceReplacementBrief;
  textOverlayPolicy: TextOverlayInstruction;
  burnInBrandCopyProhibited: true;
}

const GRADE_ORDER: Record<ReferenceGrade, number> = { A: 0, B: 1, C: 2 };

export function compareReferenceGrades(a: ReferenceGrade, b: ReferenceGrade) {
  return GRADE_ORDER[a] - GRADE_ORDER[b];
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function gradeOf(
  report: ReferenceCritiqueReport,
  evaluation: SingleReferenceEvaluation,
): ReferenceGrade {
  if (evaluation.decision === "pass_direct_replace") return "A";
  if (report.verdict === "rejected") return "C";
  return "B";
}

function scoreOf(report: ReferenceCritiqueReport): number {
  return (
    0.3 * report.compositionScore +
    0.2 * report.colorContrastScore +
    0.3 * report.safeWhitespaceRatio +
    0.2 * report.styleFitScore
  );
}

/** 多参考图逐项分级、确定性排序；输出候选而非可执行清单。 */
export function buildMultiReferenceMatrix(
  rawReports: unknown,
  rawBrief: unknown = DEFAULT_REFERENCE_REPLACEMENT_BRIEF,
): ReferenceCritiqueMatrix {
  const reports = z
    .array(referenceCritiqueReportSchema)
    .min(1)
    .parse(rawReports);
  const brief = referenceReplacementBriefSchema.parse(rawBrief);
  const seen = new Set<string>();
  for (const report of reports) {
    if (seen.has(report.referenceId))
      throw new Error(`REFERENCE_DUPLICATE_ID: ${report.referenceId}`);
    seen.add(report.referenceId);
  }

  const graded = reports.map((report) => {
    const evaluation = evaluateSingleReference(report, brief);
    return {
      referenceId: report.referenceId,
      report,
      evaluation,
      grade: gradeOf(report, evaluation),
      score: scoreOf(report),
    };
  });
  graded.sort(
    (a, b) =>
      compareReferenceGrades(a.grade, b.grade) ||
      b.score - a.score ||
      compareIds(a.referenceId, b.referenceId),
  );
  const entries: ReferenceMatrixEntry[] = graded.map((entry, index) => ({
    ...entry,
    rank: index + 1,
  }));
  return {
    entries,
    recommendedOrder: entries.map((entry) => entry.referenceId),
    recommendedIds: entries
      .filter((entry) => entry.grade !== "C")
      .map((entry) => entry.referenceId),
    requiresUserConfirmation: true,
    brief,
    textOverlayPolicy: buildTextOverlayInstruction(brief),
    burnInBrandCopyProhibited: true,
  };
}

export interface ReferenceSelectionConfirmation {
  confirmed: boolean;
  actor?: string;
}

export interface ExecutableReferenceReplacement {
  referenceId: string;
  action: "direct_replace" | "remediate_then_replace";
  remediation: ReferenceRemediation;
  textOverlay: TextOverlayInstruction;
}

export interface ConfirmedReferenceSelection {
  status: "awaiting_confirmation" | "confirmed";
  replacements: ExecutableReferenceReplacement[];
  burnInBrandCopyProhibited: true;
  note: string;
}

/**
 * 仅在显式确认后才输出可执行替代清单：未确认返回 awaiting_confirmation，
 * 选中 rejected（视角硬伤）或未知/重复 ID 一律拒绝，绝不静默降级。
 */
export function resolveConfirmedReferenceSelection(
  matrix: ReferenceCritiqueMatrix,
  selectedIds: readonly string[],
  confirmation?: ReferenceSelectionConfirmation,
): ConfirmedReferenceSelection {
  if (
    !matrix ||
    matrix.requiresUserConfirmation !== true ||
    !Array.isArray(matrix.entries)
  )
    throw new Error("REFERENCE_MATRIX_INVALID");
  const awaiting: ConfirmedReferenceSelection = {
    status: "awaiting_confirmation",
    replacements: [],
    burnInBrandCopyProhibited: true,
    note: "候选矩阵需用户显式确认后才生成可执行替代清单；品牌主文案仍须由 S2 以可编辑文本层叠加。",
  };
  if (confirmation?.confirmed !== true) return awaiting;
  if (!Array.isArray(selectedIds) || selectedIds.length === 0)
    throw new Error("REFERENCE_SELECTION_EMPTY");
  const selected = new Set<string>();
  for (const id of selectedIds) {
    if (selected.has(id))
      throw new Error(`REFERENCE_SELECTION_DUPLICATE_ID: ${id}`);
    selected.add(id);
  }
  const byId = new Map(
    matrix.entries.map((entry) => [entry.referenceId, entry]),
  );
  const replacements: ExecutableReferenceReplacement[] = [];
  for (const id of selectedIds) {
    const entry = byId.get(id);
    if (!entry) throw new Error(`REFERENCE_SELECTION_UNKNOWN_ID: ${id}`);
    if (entry.grade === "C")
      throw new Error(`REFERENCE_SELECTION_REJECTED: ${id}`);
    replacements.push({
      referenceId: id,
      action: entry.grade === "A" ? "direct_replace" : "remediate_then_replace",
      remediation: entry.evaluation.remediation,
      textOverlay: buildTextOverlayInstruction(matrix.brief),
    });
  }
  return {
    status: "confirmed",
    replacements,
    burnInBrandCopyProhibited: true,
    note: "用户已确认；每项替换仅替换产品主体，品牌主文案由 S2 以可编辑文本层叠加，禁止烤进 AI 像素。",
  };
}

/** 纯净注入端口：只描述契约，不提供任何内置/演示视觉结论。 */
export interface ReferenceVisionAnalysisRequest {
  referenceId: string;
  /** 引用资产标识，不内联像素数据。 */
  assetRef: string;
  brief: ReferenceReplacementBrief;
}

export interface ReferenceVisionAnalyzerPort {
  readonly id: string;
  analyze(
    request: ReferenceVisionAnalysisRequest,
    signal?: AbortSignal,
  ): Promise<unknown>;
}

export function requireReferenceVisionAnalyzer(
  port: ReferenceVisionAnalyzerPort | null | undefined,
): ReferenceVisionAnalyzerPort {
  if (!port || !port.id || typeof port.analyze !== "function")
    throw new Error("REFERENCE_VISION_ANALYZER_REQUIRED");
  return port;
}

/** 注入的回复必须先过严格契约，绝不把模型回复直接当作真实视觉事实。 */
export async function analyzeReferenceWithPort(
  port: ReferenceVisionAnalyzerPort | null | undefined,
  request: ReferenceVisionAnalysisRequest,
  signal?: AbortSignal,
): Promise<SingleReferenceEvaluation> {
  signal?.throwIfAborted();
  const analyzer = requireReferenceVisionAnalyzer(port);
  const { referenceId, brief } = request;
  const raw = await analyzer.analyze(request, signal);
  signal?.throwIfAborted();
  const evaluation = evaluateSingleReference(raw, brief);
  if (evaluation.referenceId !== referenceId)
    throw new Error("REFERENCE_RESULT_ID_MISMATCH");
  return evaluation;
}
