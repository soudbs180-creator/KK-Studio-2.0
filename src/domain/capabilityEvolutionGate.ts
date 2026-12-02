import { z } from "zod";
import { containsCredentialText } from "../../packages/creation-contracts/index.ts";

export const EVOLUTION_ENTITY_KINDS = [
  "model",
  "skill",
  "mcp",
  "plugin",
  "adapter",
  "workflow",
] as const;
export type EvolutionEntityKind = (typeof EVOLUTION_ENTITY_KINDS)[number];

export const EVOLUTION_STAGES = [
  "discovered",
  "security_checked",
  "canary_verified",
  "active",
  "quarantined",
  "rolled_back",
] as const;
export type EvolutionStage = (typeof EVOLUTION_STAGES)[number];

const DENIED_LICENSE_PATTERN = /AGPL|LGPL|GPL|proprietary-unlicensed/i;
const ALLOWED_LOCAL_LICENSES = new Set([
  "MIT",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "ISC",
  "Service-API",
]);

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
      (v) => !containsCredentialText(v),
      "能力进化记录不得包含密钥或凭据",
    );

export const capabilityEvolutionRecordSchema = z.strictObject({
  id: safeId,
  entityKind: z.enum(EVOLUTION_ENTITY_KINDS),
  name: safeText(160),
  version: safeText(64),
  sourceTrust: z.enum(["official", "verified_repo", "local", "untrusted"]),
  license: safeText(64),
  supportedFeatures: z.array(safeText(120)).max(64).default([]),
  inputFormat: safeText(120),
  outputFormat: safeText(120),
  contextWindowTokens: z.number().int().positive().optional(),
  qualityScore: z.number().finite().min(0).max(1),
  latencyMs: z.number().finite().nonnegative(),
  costPerCallUsd: z.number().finite().nonnegative(),
  requiredPermissions: z.array(safeText(80)).max(32).default([]),
  contractCompatible: z.boolean(),
  securityScanPassed: z.boolean(),
  permissionEscalation: z.boolean().default(false),
  requiresUnreviewedInstall: z.boolean().default(false),
  canaryVerified: z.boolean().default(false),
  stage: z.enum(EVOLUTION_STAGES),
  pinningSupported: z.boolean().default(true),
  pinnedLimitations: safeText(240).optional(),
  healthStatus: z.enum(["healthy", "degraded", "down"]).default("healthy"),
});
export type CapabilityEvolutionRecord = z.infer<
  typeof capabilityEvolutionRecordSchema
>;

export interface CandidateAdmissionDecision {
  readonly admitted: boolean;
  readonly targetStage: EvolutionStage;
  readonly reasons: string[];
  readonly metricsDelta?: {
    readonly qualityDelta: number;
    readonly latencyDeltaMs: number;
    readonly costDeltaUsd: number;
  };
}

function collectSecurityAndPolicyBlocks(
  candidate: CapabilityEvolutionRecord,
): string[] {
  const reasons: string[] = [];
  if (candidate.sourceTrust === "untrusted") {
    reasons.push("来源不可信，拒绝准入。");
  }
  if (
    DENIED_LICENSE_PATTERN.test(candidate.license) ||
    !ALLOWED_LOCAL_LICENSES.has(candidate.license)
  ) {
    reasons.push(`许可证 ${candidate.license} 不在允许白名单中。`);
  }
  if (!candidate.securityScanPassed) {
    reasons.push("安全扫描未通过，禁止进入生产候选。");
  }
  if (candidate.requiresUnreviewedInstall) {
    reasons.push("禁止因上游更新自动安装未经审查的依赖或代码。");
  }
  if (candidate.permissionEscalation) {
    reasons.push("候选版本请求扩大外部权限，需人工明确授权后方可启用。");
  }
  if (!candidate.contractCompatible) {
    reasons.push("输入/输出接口契约不兼容，保留现网稳定版本。");
  }
  if (candidate.healthStatus === "down") {
    reasons.push("候选能力健康检查不可用。");
  }
  return reasons;
}

/**
 * Evaluates whether a discovered model, Skill, MCP, or plugin update may progress
 * to canary verification or active production use without silently replacing stable versions.
 */
export function evaluateCandidateAdmission(
  rawCandidate: CapabilityEvolutionRecord,
  currentActive?: CapabilityEvolutionRecord,
): CandidateAdmissionDecision {
  const candidate = capabilityEvolutionRecordSchema.parse(rawCandidate);
  const reasons = collectSecurityAndPolicyBlocks(candidate);

  const metricsDelta = currentActive
    ? {
        qualityDelta: Number(
          (candidate.qualityScore - currentActive.qualityScore).toFixed(4),
        ),
        latencyDeltaMs: Math.round(
          candidate.latencyMs - currentActive.latencyMs,
        ),
        costDeltaUsd: Number(
          (candidate.costPerCallUsd - currentActive.costPerCallUsd).toFixed(6),
        ),
      }
    : undefined;

  if (metricsDelta && metricsDelta.qualityDelta < -0.05) {
    reasons.push(
      `行为对照验证质量退化（${metricsDelta.qualityDelta}），拒绝替换活跃版本。`,
    );
  }

  if (reasons.length > 0) {
    return {
      admitted: false,
      targetStage: "quarantined",
      reasons,
      metricsDelta,
    };
  }

  if (!candidate.canaryVerified) {
    return {
      admitted: true,
      targetStage: "security_checked",
      reasons: ["通过安全与契约检查，待完成灰度行为对照验证后方可转正。"],
      metricsDelta,
    };
  }

  return {
    admitted: true,
    targetStage: "active",
    reasons: ["通过来源、安全、契约及对照质量验证，准予灰度或上线。"],
    metricsDelta,
  };
}

export interface TaskVersionPinSnapshot {
  readonly taskId: string;
  readonly pinnedAt: string;
  readonly entries: Array<{
    readonly id: string;
    readonly entityKind: EvolutionEntityKind;
    readonly version: string;
    readonly pinningSupported: boolean;
    readonly limitationNote?: string;
  }>;
  readonly externalDynamicWarnings: string[];
}

/**
 * Pins resolved versions for an in-flight task while honestly recording limitations
 * for external hosted services whose backend weights cannot be client-pinned.
 */
export function pinTaskExecutionVersions(
  taskId: string,
  records: readonly CapabilityEvolutionRecord[],
  pinnedAt = "2026-12-01T00:00:00.000Z",
): TaskVersionPinSnapshot {
  const warnings: string[] = [];
  const entries = records.map((raw) => {
    const rec = capabilityEvolutionRecordSchema.parse(raw);
    if (!rec.pinningSupported) {
      const note =
        rec.pinnedLimitations ??
        `外部服务 ${rec.name}@${rec.version} 无法由客户端永久锁死服务端权重，已记录实测版本与限制。`;
      warnings.push(note);
      return {
        id: rec.id,
        entityKind: rec.entityKind,
        version: rec.version,
        pinningSupported: false,
        limitationNote: note,
      };
    }
    return {
      id: rec.id,
      entityKind: rec.entityKind,
      version: rec.version,
      pinningSupported: true,
    };
  });

  return {
    taskId,
    pinnedAt,
    entries,
    externalDynamicWarnings: warnings,
  };
}

export function rollbackCapabilityVersion(
  records: readonly CapabilityEvolutionRecord[],
  targetId: string,
  failingVersion: string,
  restoreVersion: string,
): {
  readonly updated: CapabilityEvolutionRecord[];
  readonly restored: boolean;
} {
  let hasTargetRestore = false;
  for (const rec of records) {
    if (rec.id === targetId && rec.version === restoreVersion) {
      hasTargetRestore = true;
    }
  }
  if (!hasTargetRestore) {
    return { updated: [...records], restored: false };
  }

  const updated = records.map((rec) => {
    if (rec.id !== targetId) return rec;
    if (rec.version === failingVersion) {
      return { ...rec, stage: "rolled_back" as const };
    }
    if (rec.version === restoreVersion) {
      return { ...rec, stage: "active" as const };
    }
    return rec;
  });
  return { updated, restored: true };
}
