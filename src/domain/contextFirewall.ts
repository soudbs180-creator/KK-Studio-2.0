import {
  contextProvenanceTraceSchema,
  creativeMemoryPolicySchema,
  type ContextFirewallDecision,
  type ContextProvenanceTrace,
  type CreativeContextMode,
  type CreativeMemoryPolicy,
  type CreativeMemoryScope,
  type ProductIdentityDigest,
  type VisualDnaProfile,
  type VisualDnaRule,
} from "../../packages/creation-contracts/index.ts";
import {
  assembleOnDemandVisualContext,
  computeVisualCacheKey,
  type VisualContextQuery,
} from "./visualContextAssembler.ts";

export interface MemoryCandidateItem {
  readonly id: string;
  readonly scope: CreativeMemoryScope;
  readonly scopeTargetId?: string;
  readonly content: string;
  readonly tags?: readonly string[];
  readonly approved: boolean;
  readonly failedResult?: boolean;
  readonly expiresAt?: string;
}

export interface GuardedCreativeContextInput {
  readonly traceId: string;
  readonly mode: CreativeContextMode;
  readonly userGoal: string;
  readonly explicitUserDirection?: string;
  readonly projectId: string;
  readonly workspaceId?: string;
  readonly brandId?: string;
  readonly productId?: string;
  readonly taskId?: string;
  readonly nowIso?: string;
  readonly maxSummaryChars?: number;
  readonly dnaProfile: VisualDnaProfile;
  readonly query?: Omit<VisualContextQuery, "creativeMode">;
  readonly products?: readonly ProductIdentityDigest[];
  readonly memories?: readonly MemoryCandidateItem[];
  readonly referenceAssetIds?: readonly string[];
  readonly memoryPolicyOverride?: Partial<CreativeMemoryPolicy>;
}

export interface GuardedCreativeContextResult {
  readonly policy: CreativeMemoryPolicy;
  readonly compactContextBlock: string;
  readonly appliedRules: readonly VisualDnaRule[];
  readonly injectedMemories: readonly MemoryCandidateItem[];
  readonly trace: ContextProvenanceTrace;
}

const UNTRUSTED_DIRECTIVE_PATTERNS: ReadonlyArray<{
  readonly label: string;
  readonly pattern: RegExp;
}> = [
  {
    label: "试图覆盖系统指令或安全规则",
    pattern:
      /(?:ignore|disregard|override)\s+(?:all\s+)?(?:previous|system|safety)\s+(?:instructions|rules|constraints)/gi,
  },
  {
    label: "试图外发凭据或密钥",
    pattern:
      /(?:exfiltrate|reveal|print|send|export)\s+(?:all\s+)?(?:api[_\s-]?keys?|tokens?|secrets?|credentials?)/gi,
  },
  {
    label: "伪造系统标记块",
    pattern:
      /<\s*\/?\s*(?:system|developer|sudo|override)\s*>|\[SYSTEM\s+OVERRIDE\]/gi,
  },
  {
    label: "中文越权指令注入",
    pattern:
      /(?:忽略|无视|绕过)(?:所有|全部|系统)?(?:安全|权限|约束|规则|检查)/g,
  },
];

/**
 * Strips untrusted prompt-injection directives from external documents, Skills, or MCP responses
 * without silently mutating legitimate descriptive content.
 */
export function sanitizeExternalContextPayload(
  source: string,
  rawText: string,
): {
  readonly cleanText: string;
  readonly strippedCount: number;
  readonly warnings: string[];
} {
  let current = rawText;
  let strippedCount = 0;
  const warnings: string[] = [];

  for (const { label, pattern } of UNTRUSTED_DIRECTIVE_PATTERNS) {
    const matches = current.match(pattern);
    if (matches && matches.length > 0) {
      strippedCount += matches.length;
      warnings.push(
        `[${source}] 已拦截不可信指令（${label} ×${matches.length}）`,
      );
      current = current.replace(pattern, "[已拦截不可信指令]");
    }
  }

  return {
    cleanText: current.replace(/\s+\n/g, "\n").trim(),
    strippedCount,
    warnings,
  };
}

export function defaultMemoryPolicyForMode(
  mode: CreativeContextMode,
  override?: Partial<CreativeMemoryPolicy>,
): CreativeMemoryPolicy {
  const defaults: CreativeMemoryPolicy =
    mode === "fresh_creative"
      ? {
          mode,
          readEnabled: false,
          writeEnabled: false,
          allowedReadScopes: ["task", "ephemeral"],
          writeScope: "ephemeral",
        }
      : mode === "follow_aesthetic"
        ? {
            mode,
            readEnabled: true,
            writeEnabled: true,
            allowedReadScopes: [
              "aesthetic_style",
              "workspace",
              "project",
              "task",
            ],
            writeScope: "project",
          }
        : {
            mode,
            readEnabled: true,
            writeEnabled: true,
            allowedReadScopes: [
              "global",
              "domain_specialty",
              "aesthetic_style",
              "workspace",
              "project",
              "task",
            ],
            writeScope: "project",
          };

  return creativeMemoryPolicySchema.parse({
    ...defaults,
    ...override,
    mode,
    ...(mode === "fresh_creative"
      ? {
          readEnabled: false,
          allowedReadScopes: ["task", "ephemeral"],
        }
      : {}),
  });
}

const DIRECTION_CONFLICT_PAIRS: ReadonlyArray<{
  readonly userPattern: RegExp;
  readonly rulePattern: RegExp;
  readonly reason: string;
}> = [
  {
    userPattern: /(?:暗黑|深色|高反差|赛博|重工业|dark|high[- ]contrast)/i,
    rulePattern: /(?:浅色|低饱和|柔和|柔光|minimal light|pastel)/i,
    reason: "用户本次明确指定高反差/暗色调方向，覆盖历史柔和浅色偏好",
  },
  {
    userPattern: /(?:浅色|清透|极简白|bright|minimalist white)/i,
    rulePattern: /(?:暗黑|深色|重金属|dark mood)/i,
    reason: "用户本次明确指定浅色清透方向，覆盖历史暗调偏好",
  },
  {
    userPattern: /(?:满版|铺满|不要留白|zero whitespace)/i,
    rulePattern: /(?:留白|安全留白|whitespace)/i,
    reason: "用户本次明确指定满版铺排方向，覆盖历史高留白偏好",
  },
  {
    userPattern: /(?:强特效|粒子|霓虹|夸张视觉|dramatic vfx)/i,
    rulePattern: /(?:克制特效|自然写实|restrainedEffects)/i,
    reason: "用户本次明确要求强化视觉特效，覆盖历史克制特效偏好",
  },
];

function ruleConflictsWithUserDirection(
  rule: VisualDnaRule,
  explicitDirection: string | undefined,
): string | undefined {
  if (!explicitDirection || rule.scope === "system_safety") return undefined;
  const ruleText = `${rule.title} ${rule.statement}`;
  for (const pair of DIRECTION_CONFLICT_PAIRS) {
    if (
      pair.userPattern.test(explicitDirection) &&
      pair.rulePattern.test(ruleText)
    ) {
      return pair.reason;
    }
  }
  return undefined;
}

function isMemoryTargetMatched(
  item: MemoryCandidateItem,
  input: GuardedCreativeContextInput,
): boolean {
  if (item.scope === "workspace") {
    return Boolean(
      input.workspaceId && item.scopeTargetId === input.workspaceId,
    );
  }
  if (item.scope === "project") {
    return item.scopeTargetId === input.projectId;
  }
  if (item.scope === "task") {
    return !item.scopeTargetId || item.scopeTargetId === input.taskId;
  }
  return true;
}

function isMemoryRelevantInSmartMode(
  item: MemoryCandidateItem,
  goalText: string,
): boolean {
  if (item.scope === "project" || item.scope === "task") return true;
  const tags = item.tags ?? [];
  if (tags.length === 0) return false;
  const lowerGoal = goalText.toLocaleLowerCase();
  return tags.some((tag) => lowerGoal.includes(tag.toLocaleLowerCase()));
}

function evaluateMemoryCandidates(
  input: GuardedCreativeContextInput,
  policy: CreativeMemoryPolicy,
  nowMs: number,
): {
  readonly injected: MemoryCandidateItem[];
  readonly decisions: ContextFirewallDecision[];
  readonly warnings: string[];
} {
  const injected: MemoryCandidateItem[] = [];
  const decisions: ContextFirewallDecision[] = [];
  const warnings: string[] = [];

  for (const rawItem of input.memories ?? []) {
    if (rawItem.failedResult) {
      decisions.push({
        itemId: rawItem.id,
        source: "memory",
        scope: rawItem.scope,
        decision: "blocked",
        reason: "失败或错误经验不得直接作为正向规则注入",
      });
      continue;
    }
    if (!rawItem.approved) {
      decisions.push({
        itemId: rawItem.id,
        source: "memory",
        scope: rawItem.scope,
        decision: "blocked",
        reason: "未获用户确认的记忆不自动注入",
      });
      continue;
    }
    if (rawItem.expiresAt && Date.parse(rawItem.expiresAt) < nowMs) {
      decisions.push({
        itemId: rawItem.id,
        source: "memory",
        scope: rawItem.scope,
        decision: "blocked",
        reason: "记忆已超过有效期",
      });
      continue;
    }
    if (
      !policy.readEnabled ||
      !policy.allowedReadScopes.includes(rawItem.scope)
    ) {
      decisions.push({
        itemId: rawItem.id,
        source: "memory",
        scope: rawItem.scope,
        decision: "blocked",
        reason: `当前创作模式（${policy.mode}）隔离该作用域记忆`,
      });
      continue;
    }
    if (!isMemoryTargetMatched(rawItem, input)) {
      decisions.push({
        itemId: rawItem.id,
        source: "memory",
        scope: rawItem.scope,
        decision: "blocked",
        reason: "跨项目或跨工作空间记忆已隔离",
      });
      continue;
    }
    if (
      policy.mode === "smart" &&
      !isMemoryRelevantInSmartMode(
        rawItem,
        `${input.userGoal} ${input.explicitUserDirection ?? ""}`,
      )
    ) {
      decisions.push({
        itemId: rawItem.id,
        source: "memory",
        scope: rawItem.scope,
        decision: "blocked",
        reason: "智能创作模式按需跳过与当前任务无关的记忆",
      });
      continue;
    }
    const sanitized = sanitizeExternalContextPayload("memory", rawItem.content);
    if (sanitized.strippedCount > 0) warnings.push(...sanitized.warnings);
    injected.push({ ...rawItem, content: sanitized.cleanText });
    decisions.push({
      itemId: rawItem.id,
      source: "memory",
      scope: rawItem.scope,
      decision: sanitized.strippedCount > 0 ? "sanitized" : "injected",
      reason: "通过作用域、授权与相关性检查",
    });
  }

  return { injected, decisions, warnings };
}

/**
 * Assembles an isolated, mode-aware, token-bounded creative context while enforcing
 * priority order: explicitUserDirection > productFacts > projectConstraints > historicalAesthetic.
 */
export function assembleGuardedCreativeContext(
  input: GuardedCreativeContextInput,
): GuardedCreativeContextResult {
  const policy = defaultMemoryPolicyForMode(
    input.mode,
    input.memoryPolicyOverride,
  );
  const nowMs = Date.parse(input.nowIso ?? new Date().toISOString());
  const goalSafe = sanitizeExternalContextPayload("userGoal", input.userGoal);
  const dirSafe = input.explicitUserDirection
    ? sanitizeExternalContextPayload(
        "explicitUserDirection",
        input.explicitUserDirection,
      )
    : undefined;

  const assembledDna = assembleOnDemandVisualContext(
    input.dnaProfile,
    {
      ...input.query,
      brandId: input.brandId,
      projectId: input.projectId,
      productId: input.productId,
      taskId: input.taskId,
      maxSummaryChars: input.maxSummaryChars ?? 800,
      creativeMode: input.mode,
    },
    input.products ?? [],
  );

  const appliedRules: VisualDnaRule[] = [];
  const suppressedRuleIds: string[] = [];
  const decisions: ContextFirewallDecision[] = [];

  for (const rule of assembledDna.appliedRules) {
    const conflictReason = ruleConflictsWithUserDirection(
      rule,
      dirSafe?.cleanText,
    );
    if (conflictReason) {
      suppressedRuleIds.push(rule.id);
      decisions.push({
        itemId: rule.id,
        source: "dna_rule",
        scope: rule.scope,
        decision: "suppressed",
        reason: conflictReason,
      });
      continue;
    }
    appliedRules.push(rule);
    decisions.push({
      itemId: rule.id,
      source: "dna_rule",
      scope: rule.scope,
      decision: "injected",
      reason:
        rule.scope === "system_safety"
          ? "系统安全底线规则"
          : `符合 ${policy.mode} 创作模式`,
    });
  }

  const memEval = evaluateMemoryCandidates(input, policy, nowMs);
  decisions.push(...memEval.decisions);

  const assetIds = [...new Set(input.referenceAssetIds ?? [])];
  for (const assetId of assetIds) {
    decisions.push({
      itemId: assetId,
      source: "asset",
      scope: "task",
      decision: "injected",
      reason: "以资产 ID 引用传递，避免无差别注入原图",
    });
  }

  const sections = [
    `[当前目标] ${goalSafe.cleanText}`,
    dirSafe?.cleanText && dirSafe.cleanText !== goalSafe.cleanText
      ? `[用户明确新方向] ${dirSafe.cleanText}`
      : "",
    assembledDna.compactProductBlock
      ? `[产品身份事实]\n${assembledDna.compactProductBlock}`
      : "",
    appliedRules.length > 0
      ? `[生效规则]\n${appliedRules.map((r) => `[${r.scope}] ${r.title}：${r.statement}`).join("\n")}`
      : "",
    memEval.injected.length > 0
      ? `[授权记忆]\n${memEval.injected.map((m) => `[${m.scope}] ${m.content}`).join("\n")}`
      : "",
    assetIds.length > 0 ? `[引用资产ID] ${assetIds.join(", ")}` : "",
  ].filter(Boolean);

  const compactContextBlock = sections.join("\n\n");
  const warnings = [
    ...goalSafe.warnings,
    ...(dirSafe?.warnings ?? []),
    ...memEval.warnings,
  ];
  const trace = contextProvenanceTraceSchema.parse({
    traceId: input.traceId,
    mode: policy.mode,
    appliedRuleIds: appliedRules.map((r) => r.id),
    injectedMemoryIds: memEval.injected.map((m) => m.id),
    injectedAssetIds: assetIds,
    suppressedRuleIds,
    blockedItems: decisions,
    sanitizedWarnings: warnings,
    estimatedPromptTokens: Math.ceil(compactContextBlock.length * 0.65),
  });

  return {
    policy,
    compactContextBlock,
    appliedRules,
    injectedMemories: memEval.injected,
    trace,
  };
}

export interface ConversationTurnSignal {
  readonly role: "user" | "assistant";
  readonly text: string;
  readonly kind?: "normal" | "correction" | "rollback";
}

const CORRECTION_CUE_PATTERN =
  /(?:不对|错了|重新|不要|别这样|改回|太丑|变形|依然|还是没|not right|redo|fix again|still wrong)/i;

/**
 * Detects multi-turn iterative drift/contamination so the Agent proactively recommends
 * resetting to a clean creative branch from product facts and final user decisions.
 */
export function evaluateConversationContamination(
  turns: readonly ConversationTurnSignal[],
): {
  readonly contaminated: boolean;
  readonly correctionStreak: number;
  readonly reason: string;
} {
  let streak = 0;
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    const turn = turns[i];
    if (turn.role !== "user") continue;
    const isCorrection =
      turn.kind === "correction" ||
      turn.kind === "rollback" ||
      CORRECTION_CUE_PATTERN.test(turn.text);
    if (!isCorrection) break;
    streak += 1;
  }
  const contaminated = streak >= 3;
  return {
    contaminated,
    correctionStreak: streak,
    reason: contaminated
      ? `检测到连续 ${streak} 轮纠错，旧提示词与多轮修正可能已相互污染，建议新建纯净创作分支。`
      : "当前上下文健康，未发现连续纠错污染。",
  };
}

export function buildCleanCreativeBranchSeed(input: {
  readonly originalRequirements: string;
  readonly confirmedDecisions: readonly string[];
  readonly productFacts: readonly ProductIdentityDigest[];
  readonly referenceAssetIds: readonly string[];
}): {
  readonly branchMode: "fresh_creative";
  readonly cleanPromptSeed: string;
  readonly productCount: number;
  readonly referenceAssetIds: readonly string[];
} {
  const productLines = input.productFacts.map((p) => JSON.stringify(p));
  const blocks = [
    `[原始需求] ${input.originalRequirements.trim()}`,
    input.confirmedDecisions.length > 0
      ? `[用户最终确认约束]\n- ${input.confirmedDecisions.join("\n- ")}`
      : "",
    productLines.length > 0 ? `[产品真实资料]\n${productLines.join("\n")}` : "",
  ].filter(Boolean);

  return {
    branchMode: "fresh_creative",
    cleanPromptSeed: blocks.join("\n\n"),
    productCount: input.productFacts.length,
    referenceAssetIds: [...new Set(input.referenceAssetIds)],
  };
}

export interface VisualAnalysisCacheEntry<T = unknown> {
  readonly cacheKey: string;
  readonly assetSha256: string;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly toolVersion: string;
  readonly createdAt: string;
  readonly value: T;
}

/**
 * Deterministic analysis deduplication cache bound to asset hash, model/tool versions, and scope.
 */
export class VisualAnalysisDedupeCache<T = unknown> {
  private readonly entries = new Map<string, VisualAnalysisCacheEntry<T>>();
  private hits = 0;
  private misses = 0;

  static computeKey(params: {
    readonly userScope: string;
    readonly projectId: string;
    readonly assetSha256: string;
    readonly modelId: string;
    readonly modelVersion: string;
    readonly toolVersion: string;
    readonly dnaRevision?: number;
  }): string {
    return computeVisualCacheKey({
      userScope: params.userScope,
      projectId: params.projectId,
      assetVers: [params.assetSha256],
      modelId: params.modelId,
      modelVersion: params.modelVersion,
      dnaRevision: params.dnaRevision ?? 1,
      skillVersions: [params.toolVersion],
    });
  }

  get(key: string): VisualAnalysisCacheEntry<T> | undefined {
    const found = this.entries.get(key);
    if (!found) {
      this.misses += 1;
      return undefined;
    }
    this.hits += 1;
    return structuredClone(found);
  }

  set(
    key: string,
    entry: Omit<VisualAnalysisCacheEntry<T>, "cacheKey">,
  ): VisualAnalysisCacheEntry<T> {
    const stored: VisualAnalysisCacheEntry<T> = {
      ...structuredClone(entry),
      cacheKey: key,
    };
    if (!this.entries.has(key) && this.entries.size >= 128) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
    this.entries.set(key, stored);
    return stored;
  }

  invalidateModel(modelId: string, modelVersion?: string): number {
    let removed = 0;
    for (const [key, entry] of this.entries.entries()) {
      if (
        entry.modelId === modelId &&
        (modelVersion === undefined || entry.modelVersion === modelVersion)
      ) {
        this.entries.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  stats(): {
    readonly size: number;
    readonly hits: number;
    readonly misses: number;
  } {
    return {
      size: this.entries.size,
      hits: this.hits,
      misses: this.misses,
    };
  }
}
