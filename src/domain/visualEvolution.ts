import { z } from "zod";
import {
  containsCredentialText,
  type VisualDnaCategory,
  type VisualDnaParameters,
  type VisualDnaProfile,
  type VisualDnaRule,
  type VisualDnaScope,
  VISUAL_DNA_CATEGORIES,
  VISUAL_DNA_SCOPES,
  visualDnaParametersSchema,
  visualDnaProfileSchema,
} from "../../packages/creation-contracts/index.ts";

export const VISUAL_FEEDBACK_KINDS = [
  "accepted_delivery",
  "rejected_output",
  "regenerated",
  "localized_retouch",
  "favorited",
  "explicit_correction",
  "ab_winner_selected",
] as const;
export type VisualFeedbackKind = (typeof VISUAL_FEEDBACK_KINDS)[number];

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
    .refine((v) => !containsCredentialText(v), "反馈信号不得包含密钥或凭据");

export const visualFeedbackSignalSchema = z.strictObject({
  signalId: safeId,
  kind: z.enum(VISUAL_FEEDBACK_KINDS),
  taskId: safeId,
  projectId: safeId,
  brandId: safeId.optional(),
  productId: safeId.optional(),
  assetId: z
    .string()
    .regex(/^asset-[a-f0-9]{24}$/)
    .optional(),
  category: z.enum(VISUAL_DNA_CATEGORIES),
  proposedScope: z.enum(VISUAL_DNA_SCOPES),
  proposedScopeTargetId: safeId.optional(),
  observation: safeText(800),
  parameters: visualDnaParametersSchema,
  /** True ONLY when the user explicitly states a durable rule (e.g. "以后默认都…"). */
  explicitDurableIntent: z.boolean().default(false),
  /** True when observation concerns product-specific geometry/components/ports/logos. */
  isProductSpecificStructure: z.boolean().default(false),
  createdAt: safeText(64),
});
export type VisualFeedbackSignal = z.infer<typeof visualFeedbackSignalSchema>;

export type CandidatePromotionStatus =
  | "observing_insufficient_evidence"
  | "blocked_scope_violation"
  | "blocked_benchmark_regression"
  | "ready_for_approval";

export interface VisualEvolutionCandidate {
  readonly candidateId: string;
  readonly scope: VisualDnaScope;
  readonly scopeTargetId?: string;
  readonly category: VisualDnaCategory;
  readonly title: string;
  readonly statement: string;
  readonly parameters?: VisualDnaParameters;
  readonly supportingSignalIds: readonly string[];
  readonly distinctTaskCount: number;
  readonly confidence: number;
  readonly conflictsWithRuleIds: readonly string[];
  readonly status: CandidatePromotionStatus;
  readonly blockReason?: string;
}

const PRODUCT_STRUCTURE_KEYWORDS =
  /(?:按键|按钮|开孔|接口|摄像头数量|双摄|三摄|丝印|螺孔|卡槽|组件数量|机身厚度|专属配色|sku)/i;
const FORBIDDEN_SYSTEM_MUTATION_KEYWORDS =
  /(?:绕过权限|关闭安全检查|修改计费|跳过预算门|明文密钥|自动扣费|修改核心代码|模型权重)/i;

function isStructuralSignal(signal: VisualFeedbackSignal): boolean {
  return (
    signal.isProductSpecificStructure ||
    PRODUCT_STRUCTURE_KEYWORDS.test(signal.observation)
  );
}

function normalizeStatementKey(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

function hasMatchingScopeTarget(signal: VisualFeedbackSignal): boolean {
  const target = signal.proposedScopeTargetId;
  switch (signal.proposedScope) {
    case "user_global":
      return target === undefined;
    case "brand":
      return target !== undefined && target === signal.brandId;
    case "project":
      return target !== undefined && target === signal.projectId;
    case "product":
      return target !== undefined && target === signal.productId;
    default:
      return true;
  }
}

function detectRuleConflicts(
  profile: VisualDnaProfile,
  scope: VisualDnaScope,
  scopeTargetId: string | undefined,
  category: VisualDnaCategory,
  parameters: VisualDnaParameters | undefined,
  statement: string,
): string[] {
  const conflicts: string[] = [];
  for (const existing of profile.rules) {
    if (!existing.enabled || existing.deletedAt) continue;
    if (existing.scope !== scope || existing.scopeTargetId !== scopeTargetId)
      continue;
    if (existing.category !== category) continue;

    if (
      parameters?.conciseNaturalPrompt !== undefined &&
      existing.parameters?.conciseNaturalPrompt !== undefined &&
      parameters.conciseNaturalPrompt !==
        existing.parameters.conciseNaturalPrompt
    ) {
      conflicts.push(existing.id);
      continue;
    }
    if (
      parameters?.minSafeWhitespaceRatio !== undefined &&
      existing.parameters?.minSafeWhitespaceRatio !== undefined &&
      Math.abs(
        parameters.minSafeWhitespaceRatio -
          existing.parameters.minSafeWhitespaceRatio,
      ) >= 0.15
    ) {
      conflicts.push(existing.id);
      continue;
    }
    const wantNoLeaveBlank =
      /(?:铺满|零留白|不要留白)/.test(statement) &&
      /(?:充分留白|安全留白)/.test(existing.statement);
    if (wantNoLeaveBlank) {
      conflicts.push(existing.id);
    }
  }
  return conflicts;
}

/**
 * Extracts and validates candidate rules from user feedback signals:
 * - Blocks unauthorized mutations to `system_safety`, permissions, or billing;
 * - Blocks cross-product contamination of product-specific structural requirements;
 * - Prevents single implicit edits/regenerations from becoming `user_global` aesthetic rules.
 */
export function extractEvolutionCandidates(
  rawSignals: readonly VisualFeedbackSignal[],
  currentProfile: VisualDnaProfile,
  options?: { minDistinctTasksForGlobalImplicit?: number },
): VisualEvolutionCandidate[] {
  const signals = z
    .array(visualFeedbackSignalSchema)
    .max(500)
    .parse(rawSignals);
  const minTasks = Math.max(3, options?.minDistinctTasksForGlobalImplicit ?? 3);
  if (new Set(signals.map((signal) => signal.signalId)).size !== signals.length)
    throw new Error("EVOLUTION_DUPLICATE_SIGNAL");

  const groups = new Map<string, VisualFeedbackSignal[]>();
  for (const sig of signals) {
    const key = [
      sig.proposedScope,
      sig.proposedScopeTargetId ?? "",
      sig.category,
      normalizeStatementKey(sig.observation),
      JSON.stringify(sig.parameters ?? null),
    ].join("|");
    const list = groups.get(key) ?? [];
    list.push(sig);
    groups.set(key, list);
  }

  const candidates: VisualEvolutionCandidate[] = [];
  let index = 0;
  for (const [, group] of groups) {
    index += 1;
    const head = group[0];
    const distinctTasks = new Set(group.map((s) => s.taskId)).size;
    const anyExplicit = group.some(
      (s) => s.kind === "explicit_correction" && s.explicitDurableIntent,
    );
    const anyStructural = group.some(isStructuralSignal);

    if (
      head.proposedScope === "system_safety" ||
      FORBIDDEN_SYSTEM_MUTATION_KEYWORDS.test(head.observation) ||
      head.parameters?.burnInBrandCopyProhibited === false
    ) {
      candidates.push({
        candidateId: `cand-${index}`,
        scope: head.proposedScope,
        scopeTargetId: head.proposedScopeTargetId,
        category: head.category,
        title: `受阻候选规则 #${index}`,
        statement: head.observation,
        parameters: head.parameters,
        supportingSignalIds: group.map((s) => s.signalId),
        distinctTaskCount: distinctTasks,
        confidence: 0,
        conflictsWithRuleIds: [],
        status: "blocked_scope_violation",
        blockReason:
          "EVOLUTION_FORBIDDEN_TARGET: 系统安全、计费、权限和品牌文案保护不可由反馈关闭。",
      });
      continue;
    }

    if (
      group.some((signal) => !hasMatchingScopeTarget(signal)) ||
      (anyStructural && head.proposedScope !== "product")
    ) {
      candidates.push({
        candidateId: `cand-${index}`,
        scope: head.proposedScope,
        scopeTargetId: head.proposedScopeTargetId,
        category: head.category,
        title: `受阻跨产品结构规则 #${index}`,
        statement: head.observation,
        parameters: head.parameters,
        supportingSignalIds: group.map((s) => s.signalId),
        distinctTaskCount: distinctTasks,
        confidence: 0,
        conflictsWithRuleIds: [],
        status: "blocked_scope_violation",
        blockReason:
          "EVOLUTION_SCOPE_MISMATCH: 反馈来源必须与目标作用域一致，产品结构只可在对应产品内生效。",
      });
      continue;
    }

    if (head.proposedScope === "task_ephemeral") {
      candidates.push({
        candidateId: `cand-${index}`,
        scope: "task_ephemeral",
        category: head.category,
        title: `单次任务临时要求 #${index}`,
        statement: head.observation,
        parameters: head.parameters,
        supportingSignalIds: group.map((s) => s.signalId),
        distinctTaskCount: distinctTasks,
        confidence: 0.3,
        conflictsWithRuleIds: [],
        status: "observing_insufficient_evidence",
        blockReason: "单次任务临时调整仅当轮生效，不写入长期视觉基因。",
      });
      continue;
    }

    const baseConfidence = anyExplicit
      ? Math.min(0.95, 0.75 + (distinctTasks - 1) * 0.08)
      : Math.min(0.9, 0.25 + (distinctTasks - 1) * 0.22);

    const conflicts = detectRuleConflicts(
      currentProfile,
      head.proposedScope,
      head.proposedScopeTargetId,
      head.category,
      head.parameters,
      head.observation,
    );

    const enoughForPromotion =
      anyExplicit ||
      (head.proposedScope === "user_global"
        ? distinctTasks >= minTasks
        : distinctTasks >= 2);

    candidates.push({
      candidateId: `cand-${index}`,
      scope: head.proposedScope,
      scopeTargetId: head.proposedScopeTargetId,
      category: head.category,
      title:
        head.category === "composition_whitespace_ratio"
          ? "安全留白"
          : `${head.category} 进化候选 #${index}`,
      statement: head.observation,
      parameters: head.parameters,
      supportingSignalIds: group.map((s) => s.signalId),
      distinctTaskCount: distinctTasks,
      confidence: Number(
        (enoughForPromotion &&
        distinctTasks >= 2 &&
        group.every(({ kind }) => kind === "accepted_delivery")
          ? Math.max(0.5, baseConfidence)
          : baseConfidence
        ).toFixed(2),
      ),
      conflictsWithRuleIds: conflicts,
      status: enoughForPromotion
        ? "ready_for_approval"
        : "observing_insufficient_evidence",
      blockReason: enoughForPromotion
        ? undefined
        : `单次或少量隐式操作（当前仅 ${distinctTasks} 个独立任务）不足以推广为长期偏好，继续观察。`,
    });
  }

  return candidates;
}

export interface VisualBenchmarkSample {
  readonly sampleId: string;
  readonly assetId: string;
  readonly expectedVerdict: "approved" | "rejected";
  readonly whitespaceRatio: number;
  readonly hasBurnedInCopy?: boolean;
  readonly lensMm?: number;
  readonly subjectAreaRatio?: number;
  readonly conciseNaturalPrompt?: boolean;
  readonly restrainedEffects?: boolean;
}

export interface BenchmarkEvaluationResult {
  readonly passed: boolean;
  readonly totalSamples: number;
  readonly regressions: readonly string[];
}

/**
 * Evaluates a candidate rule against historical verified design samples
 * before allowing promotion into VisualDNA.
 */
export function evaluateCandidateAgainstBenchmark(
  candidate: VisualEvolutionCandidate,
  samples: readonly VisualBenchmarkSample[],
): BenchmarkEvaluationResult {
  if (candidate.status !== "ready_for_approval") {
    return {
      passed: false,
      totalSamples: samples.length,
      regressions: [candidate.blockReason ?? "候选规则未达到可评估状态"],
    };
  }
  const regressions: string[] = [];
  const positive = samples.filter(
    (sample) => sample.expectedVerdict === "approved",
  );
  const parameters = visualDnaParametersSchema.parse(candidate.parameters);
  if (!positive.length) regressions.push("缺少已验收的历史样本");
  if (
    !parameters ||
    !Object.values(parameters).some((value) => value !== undefined)
  )
    regressions.push("当前样本没有可执行验证的候选参数");
  for (const sample of positive) {
    if (
      !/^asset-[a-f0-9]{24}$/.test(sample.assetId) ||
      !Number.isFinite(sample.whitespaceRatio) ||
      sample.whitespaceRatio < 0 ||
      sample.whitespaceRatio > 1 ||
      (sample.lensMm !== undefined &&
        (!Number.isFinite(sample.lensMm) ||
          sample.lensMm < 4 ||
          sample.lensMm > 2000)) ||
      (sample.hasBurnedInCopy !== undefined &&
        typeof sample.hasBurnedInCopy !== "boolean")
    ) {
      regressions.push(`样本 ${sample.sampleId}: 历史证据无效`);
      continue;
    }
    const minWs = parameters?.minSafeWhitespaceRatio;
    if (minWs !== undefined && sample.whitespaceRatio < minWs) {
      regressions.push(
        `样本 ${sample.sampleId}: 历史合格作品留白比 ${sample.whitespaceRatio} 将被新阈值 ${minWs} 误判拒绝`,
      );
    }
    const lensRange = parameters?.preferredLensMmRange;
    if (
      lensRange &&
      (sample.lensMm === undefined ||
        sample.lensMm < lensRange[0] ||
        sample.lensMm > lensRange[1])
    ) {
      regressions.push(
        `样本 ${sample.sampleId}: 焦段缺失或超出候选区间 [${lensRange[0]}, ${lensRange[1]}]`,
      );
    }
    const subject = parameters?.subjectAreaRatioRange;
    if (
      subject &&
      (sample.subjectAreaRatio === undefined ||
        !Number.isFinite(sample.subjectAreaRatio) ||
        sample.subjectAreaRatio < subject[0] ||
        sample.subjectAreaRatio > subject[1])
    )
      regressions.push(`样本 ${sample.sampleId}: 主体占比缺失或违反候选区间`);
    if (
      parameters?.conciseNaturalPrompt !== undefined &&
      sample.conciseNaturalPrompt !== parameters.conciseNaturalPrompt
    )
      regressions.push(`样本 ${sample.sampleId}: 提示词风格缺少候选验证`);
    if (
      parameters?.restrainedEffects !== undefined &&
      sample.restrainedEffects !== parameters.restrainedEffects
    )
      regressions.push(`样本 ${sample.sampleId}: 特效控制缺少候选验证`);
    if (
      parameters?.burnInBrandCopyProhibited === true &&
      sample.hasBurnedInCopy !== false
    )
      regressions.push(`样本 ${sample.sampleId}: 文案分层缺少候选验证`);
  }
  return {
    passed: regressions.length === 0,
    totalSamples: samples.length,
    regressions,
  };
}

export interface VisualEvolutionApproval {
  readonly approvedBy: "user" | "authorized_policy";
  readonly expectedRevision: number;
  readonly supportingSignals: readonly VisualFeedbackSignal[];
  readonly benchmarkSamples: readonly VisualBenchmarkSample[];
  readonly replaceConflictRuleIds?: readonly string[];
  readonly allowAutomaticPromotion?: boolean;
  readonly nowIso?: string;
}

function hasSameIds(
  left: readonly string[],
  right: readonly string[],
): boolean {
  const ids = new Set(right);
  return (
    left.length === right.length &&
    new Set(left).size === left.length &&
    left.every((id) => ids.has(id))
  );
}

function isSystemRule(rule: VisualDnaRule): boolean {
  return rule.scope === "system_safety" || rule.source === "system_builtin";
}

function verifyPromotionCandidate(
  profile: VisualDnaProfile,
  candidate: VisualEvolutionCandidate,
  approval: VisualEvolutionApproval,
): VisualEvolutionCandidate {
  if (approval.expectedRevision !== profile.revision)
    throw new Error("VISUAL_DNA_REVISION_CONFLICT");
  const ids = new Set(candidate.supportingSignalIds);
  const source = approval.supportingSignals.filter((signal) =>
    ids.has(signal.signalId),
  );
  const [rebuilt, other] = extractEvolutionCandidates(source, profile);
  if (
    !rebuilt ||
    other ||
    rebuilt.status !== "ready_for_approval" ||
    !hasSameIds(candidate.supportingSignalIds, rebuilt.supportingSignalIds) ||
    normalizeStatementKey(candidate.statement) !==
      normalizeStatementKey(rebuilt.statement) ||
    candidate.scope !== rebuilt.scope ||
    candidate.scopeTargetId !== rebuilt.scopeTargetId ||
    candidate.category !== rebuilt.category ||
    JSON.stringify(
      visualDnaParametersSchema.parse(candidate.parameters) ?? null,
    ) !== JSON.stringify(rebuilt.parameters ?? null)
  )
    throw new Error("EVOLUTION_EVIDENCE_MISMATCH");

  const conflicts = rebuilt.conflictsWithRuleIds;
  if (
    !hasSameIds(conflicts, candidate.conflictsWithRuleIds) ||
    !hasSameIds(conflicts, approval.replaceConflictRuleIds ?? []) ||
    profile.rules.some(
      (rule) =>
        conflicts.includes(rule.id) && (isSystemRule(rule) || !rule.revocable),
    )
  )
    throw new Error("EVOLUTION_CONFLICT_NOT_AUTHORIZED");
  if (approval.approvedBy !== "user") {
    const allowed =
      approval.approvedBy === "authorized_policy" &&
      approval.allowAutomaticPromotion === true &&
      rebuilt.scope === "user_global" &&
      [
        "aesthetic_preference",
        "prompt_writing_style",
        "composition_whitespace_ratio",
      ].includes(rebuilt.category) &&
      rebuilt.distinctTaskCount >= 3 &&
      rebuilt.confidence >= 0.8 &&
      conflicts.length === 0;
    if (!allowed) throw new Error("EVOLUTION_POLICY_NOT_AUTHORIZED");
  }
  const benchmark = evaluateCandidateAgainstBenchmark(
    rebuilt,
    approval.benchmarkSamples,
  );
  if (!benchmark.passed)
    throw new Error(`EVOLUTION_BENCHMARK_FAILED: ${benchmark.regressions[0]}`);
  return rebuilt;
}

/**
 * Applies an explicitly approved candidate rule to VisualDnaProfile,
 * incrementing version/revision and preserving a bounded rollback snapshot.
 */
export function applyApprovedEvolutionCandidate(
  profile: VisualDnaProfile,
  candidate: VisualEvolutionCandidate,
  approval: VisualEvolutionApproval,
): VisualDnaProfile {
  if (candidate.status !== "ready_for_approval") {
    throw new Error(
      `CANDIDATE_NOT_PROMOTABLE: ${candidate.blockReason ?? candidate.status}`,
    );
  }
  const verified = verifyPromotionCandidate(profile, candidate, approval);
  const nowIso = approval.nowIso ?? new Date().toISOString();
  const snapshotEntry = {
    revision: profile.revision,
    savedAt: nowIso,
    reason: `晋升候选规则 ${safeId.parse(candidate.candidateId)} 前快照`,
    rules: structuredClone(profile.rules),
  };

  const disabledConflicts = new Set(verified.conflictsWithRuleIds);
  const updatedRules: VisualDnaRule[] = profile.rules.map((r) =>
    disabledConflicts.has(r.id)
      ? { ...r, enabled: false, version: r.version + 1, updatedAt: nowIso }
      : r,
  );

  const newRuleId = `evo.${verified.scope}.${verified.category}.${profile.revision + 1}`;
  updatedRules.push({
    id: newRuleId,
    scope: verified.scope,
    scopeTargetId: verified.scopeTargetId,
    category: verified.category,
    title: verified.title,
    statement: verified.statement,
    parameters: verified.parameters,
    caseAssetIds: [
      ...new Set(
        approval.benchmarkSamples
          .filter(({ expectedVerdict }) => expectedVerdict === "approved")
          .map(({ assetId }) => assetId),
      ),
    ].slice(0, 32),
    source: "feedback_evolved",
    sourceRefs: verified.supportingSignalIds.slice(0, 32),
    version: 1,
    confidence: verified.confidence,
    enabled: true,
    revocable: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  return visualDnaProfileSchema.parse({
    schemaVersion: 1,
    revision: profile.revision + 1,
    updatedAt: nowIso,
    rules: updatedRules,
    history: [...profile.history, snapshotEntry].slice(-20),
  });
}

/**
 * Deterministic one-step rollback of VisualDnaProfile to any saved historical revision.
 */
export function rollbackVisualDnaProfile(
  profile: VisualDnaProfile,
  targetRevision: number,
  nowIso = new Date().toISOString(),
): VisualDnaProfile {
  const target = profile.history.find((h) => h.revision === targetRevision);
  if (!target) {
    throw new Error(`VISUAL_DNA_REVISION_NOT_FOUND: ${targetRevision}`);
  }
  const backupCurrent = {
    revision: profile.revision,
    savedAt: nowIso,
    reason: `回滚至版本 ${targetRevision} 前备份`,
    rules: structuredClone(profile.rules),
  };
  return visualDnaProfileSchema.parse({
    schemaVersion: 1,
    revision: profile.revision + 1,
    updatedAt: nowIso,
    rules: structuredClone(target.rules),
    history: [...profile.history, backupCurrent].slice(-20),
  });
}
