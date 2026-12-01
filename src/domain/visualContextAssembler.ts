import {
  type CreativeContextMode,
  type ProductIdentityDigest,
  type VisualDnaCategory,
  type VisualDnaProfile,
  type VisualDnaRule,
  VISUAL_DNA_SCOPE_PRECEDENCE,
} from "../../packages/creation-contracts/index.ts";

export interface VisualContextQuery {
  readonly brandId?: string;
  readonly projectId?: string;
  readonly productId?: string;
  readonly taskId?: string;
  readonly categories?: readonly VisualDnaCategory[];
  readonly ephemeralRules?: readonly VisualDnaRule[];
  readonly minConfidence?: number;
  readonly maxSummaryChars?: number;
  readonly creativeMode?: CreativeContextMode;
}

export interface AssembledVisualContext {
  readonly appliedRules: readonly VisualDnaRule[];
  readonly compactDnaBlock: string;
  readonly compactProductBlock: string;
  readonly estimatedTokens: number;
}

function matchesScope(rule: VisualDnaRule, query: VisualContextQuery): boolean {
  switch (rule.scope) {
    case "system_safety":
    case "user_global":
      return true;
    case "brand":
      return Boolean(query.brandId && rule.scopeTargetId === query.brandId);
    case "project":
      return Boolean(query.projectId && rule.scopeTargetId === query.projectId);
    case "product":
      return Boolean(query.productId && rule.scopeTargetId === query.productId);
    case "task_ephemeral":
      return !rule.scopeTargetId || rule.scopeTargetId === query.taskId;
  }
}

/**
 * Resolves effective Visual DNA rules on demand for the current task scope,
 * respecting scope precedence without loading disabled, deleted, or unrelated product/brand rules.
 */
export function resolveEffectiveVisualDnaRules(
  profile: VisualDnaProfile,
  query: VisualContextQuery = {},
): VisualDnaRule[] {
  const minConf = query.minConfidence ?? 0.5;
  const categoryFilter = query.categories ? new Set(query.categories) : null;
  const persisted = profile.rules.filter((rule) => {
    if (rule.scope === "task_ephemeral") return false;
    if (query.creativeMode === "fresh_creative") {
      return rule.scope === "system_safety";
    }
    return true;
  });
  const transient = (query.ephemeralRules ?? []).filter(
    (rule) => rule.scope === "task_ephemeral",
  );
  const candidates = [...persisted, ...transient].filter((rule) => {
    if (rule.scope === "system_safety") return rule.source === "system_builtin";
    return (
      rule.enabled &&
      !rule.deletedAt &&
      rule.confidence >= minConf &&
      matchesScope(rule, query) &&
      (!categoryFilter || categoryFilter.has(rule.category))
    );
  });

  candidates.sort(
    (a, b) =>
      VISUAL_DNA_SCOPE_PRECEDENCE[b.scope] -
        VISUAL_DNA_SCOPE_PRECEDENCE[a.scope] ||
      b.confidence - a.confidence ||
      a.id.localeCompare(b.id),
  );
  const seen = new Set<string>();
  return candidates.filter(({ id }) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/**
 * Assembles a token-bounded context digest so inter-agent calls pass compact
 * structured summaries and asset references instead of full histories or raw images.
 */
export function assembleOnDemandVisualContext(
  profile: VisualDnaProfile,
  query: VisualContextQuery,
  products: readonly ProductIdentityDigest[] = [],
): AssembledVisualContext {
  // The character budget is for optional preferences. Built-in rules always travel whole.
  const requestedChars = query.maxSummaryChars ?? 800;
  const maxChars = Number.isFinite(requestedChars)
    ? Math.max(0, requestedChars)
    : 800;
  const rules = resolveEffectiveVisualDnaRules(profile, query);
  const selectedRules: VisualDnaRule[] = [];
  const lines: string[] = [];
  let usedChars = 0;

  for (const rule of rules) {
    const line = `[${rule.scope}] ${rule.title}：${rule.statement}`;
    const nextSize = usedChars + line.length + (lines.length ? 1 : 0);
    if (rule.scope !== "system_safety" && nextSize > maxChars) continue;
    selectedRules.push(rule);
    lines.push(line);
    usedChars = nextSize;
  }

  const productLines = products.map((p) => {
    const comps = p.criticalComponents
      .map((c) => `${c.name}×${c.exactCount}`)
      .join("、");
    return `产品[${p.productId}@v${p.revision} · SKU:${p.selectedSku.skuId}(${p.selectedSku.colorName})]：${p.silhouetteSummary}；关键组件：${comps}；参考资产：${p.primaryReferenceAssetIds.join(",")}`;
  });

  const compactDnaBlock = lines.join("\n");
  const compactProductBlock = productLines.join("\n");
  const totalChars = compactDnaBlock.length + compactProductBlock.length;
  const estimatedTokens = Math.ceil(totalChars * 0.65);

  return {
    appliedRules: selectedRules,
    compactDnaBlock,
    compactProductBlock,
    estimatedTokens,
  };
}

function fnv1aHex(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/**
 * Computes a deterministic multi-dimensional cache key scoped by user, project,
 * asset version/hash, model version, and VisualDNA / Skill versions (zero Node dependency).
 */
export function computeVisualCacheKey(parts: {
  readonly userScope: string;
  readonly projectId: string;
  readonly assetVers: readonly string[];
  readonly modelId: string;
  readonly modelVersion?: string;
  readonly dnaRevision: number;
  readonly productRevisions?: readonly string[];
  readonly skillVersions?: readonly string[];
  readonly extraKey?: string;
}): string {
  const canonical = JSON.stringify([
    parts.userScope,
    parts.projectId,
    [...parts.assetVers].sort(),
    parts.modelId,
    parts.modelVersion ?? "default",
    parts.dnaRevision,
    [...(parts.productRevisions ?? [])].sort(),
    [...(parts.skillVersions ?? [])].sort(),
    parts.extraKey ?? "",
  ]);
  return [
    fnv1aHex(canonical, 0x811c9dc5),
    fnv1aHex(canonical, 0x9e3779b9),
    fnv1aHex(canonical, 0x85ebca6b),
    fnv1aHex(canonical, 0xc2b2ae35),
  ].join("");
}

export interface VisualDeliverableRunMetric {
  readonly runId: string;
  readonly qualified: boolean;
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly cacheHit: boolean;
  readonly durationMs: number;
  readonly generationCount: number;
  readonly reworkRounds: number;
  /** Recorded ONLY when a verified upstream `TaskCostReceipt` (`actual`) exists. */
  readonly verifiedActualCostUsd?: number;
}

export interface VisualCostObservabilitySummary {
  readonly totalRuns: number;
  readonly qualifiedDeliverables: number;
  readonly firstPassYield: number;
  readonly cacheHitRate: number;
  readonly totalTokens: number;
  readonly avgTokensPerQualifiedDeliverable: number | null;
  readonly totalVerifiedCostUsd: number | null;
  readonly avgDurationMs: number;
  readonly totalGenerations: number;
  readonly totalReworkRounds: number;
}

export function summarizeVisualDeliverableMetrics(
  runs: readonly VisualDeliverableRunMetric[],
): VisualCostObservabilitySummary {
  if (runs.length === 0) {
    return {
      totalRuns: 0,
      qualifiedDeliverables: 0,
      firstPassYield: 0,
      cacheHitRate: 0,
      totalTokens: 0,
      avgTokensPerQualifiedDeliverable: null,
      totalVerifiedCostUsd: null,
      avgDurationMs: 0,
      totalGenerations: 0,
      totalReworkRounds: 0,
    };
  }
  const qualified = runs.filter((r) => r.qualified);
  const firstPass = runs.filter((r) => r.qualified && r.reworkRounds === 0);
  const cacheHits = runs.filter((r) => r.cacheHit);
  const totalTokens = runs.reduce(
    (sum, r) => sum + r.promptTokens + r.completionTokens,
    0,
  );
  const withVerifiedCost = runs.filter(
    (r) => typeof r.verifiedActualCostUsd === "number",
  );
  const totalVerifiedCostUsd =
    withVerifiedCost.length > 0
      ? Number(
          withVerifiedCost
            .reduce((sum, r) => sum + (r.verifiedActualCostUsd ?? 0), 0)
            .toFixed(6),
        )
      : null;

  return {
    totalRuns: runs.length,
    qualifiedDeliverables: qualified.length,
    firstPassYield: Number((firstPass.length / runs.length).toFixed(4)),
    cacheHitRate: Number((cacheHits.length / runs.length).toFixed(4)),
    totalTokens,
    avgTokensPerQualifiedDeliverable:
      qualified.length > 0 ? Math.round(totalTokens / qualified.length) : null,
    totalVerifiedCostUsd,
    avgDurationMs: Math.round(
      runs.reduce((sum, r) => sum + r.durationMs, 0) / runs.length,
    ),
    totalGenerations: runs.reduce((sum, r) => sum + r.generationCount, 0),
    totalReworkRounds: runs.reduce((sum, r) => sum + r.reworkRounds, 0),
  };
}
