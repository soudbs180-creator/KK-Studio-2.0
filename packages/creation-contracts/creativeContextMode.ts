import { z } from "zod";
import { containsCredentialText } from "./securityText.ts";

export const CREATIVE_CONTEXT_MODES = [
  "smart",
  "follow_aesthetic",
  "fresh_creative",
] as const;
export type CreativeContextMode = (typeof CREATIVE_CONTEXT_MODES)[number];

export const CREATIVE_CONTEXT_MODE_LABELS: Readonly<
  Record<CreativeContextMode, string>
> = {
  smart: "智能创作",
  follow_aesthetic: "遵循我的审美",
  fresh_creative: "全新创意",
};

export const CREATIVE_MEMORY_SCOPES = [
  "global",
  "domain_specialty",
  "aesthetic_style",
  "workspace",
  "project",
  "task",
  "ephemeral",
] as const;
export type CreativeMemoryScope = (typeof CREATIVE_MEMORY_SCOPES)[number];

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
      (value) => !containsCredentialText(value),
      "上下文元数据不得包含密钥或凭据",
    );

export const creativeMemoryPolicySchema = z.strictObject({
  mode: z.enum(CREATIVE_CONTEXT_MODES),
  readEnabled: z.boolean(),
  writeEnabled: z.boolean(),
  allowedReadScopes: z.array(z.enum(CREATIVE_MEMORY_SCOPES)).max(7),
  writeScope: z.enum(CREATIVE_MEMORY_SCOPES).optional(),
});
export type CreativeMemoryPolicy = z.infer<typeof creativeMemoryPolicySchema>;

export const contextFirewallDecisionSchema = z.strictObject({
  itemId: safeId,
  source: z.enum(["dna_rule", "memory", "external_payload", "asset"]),
  scope: z.string().trim().min(1).max(64),
  decision: z.enum(["injected", "blocked", "suppressed", "sanitized"]),
  reason: safeText(300),
});
export type ContextFirewallDecision = z.infer<
  typeof contextFirewallDecisionSchema
>;

export const contextProvenanceTraceSchema = z.strictObject({
  traceId: safeId,
  mode: z.enum(CREATIVE_CONTEXT_MODES),
  appliedRuleIds: z.array(safeId).max(200),
  injectedMemoryIds: z.array(safeId).max(200),
  injectedAssetIds: z.array(safeId).max(200),
  suppressedRuleIds: z.array(safeId).max(200),
  blockedItems: z.array(contextFirewallDecisionSchema).max(500),
  sanitizedWarnings: z.array(safeText(300)).max(100),
  estimatedPromptTokens: z.number().int().nonnegative(),
});
export type ContextProvenanceTrace = z.infer<
  typeof contextProvenanceTraceSchema
>;

export const taskResourceTelemetrySchema = z.strictObject({
  taskId: safeId,
  promptTokens: z.number().int().nonnegative(),
  completionTokens: z.number().int().nonnegative(),
  cacheHits: z.number().int().nonnegative(),
  cacheMisses: z.number().int().nonnegative(),
  modelCalls: z.number().int().nonnegative(),
  toolCalls: z.number().int().nonnegative(),
  deterministicBypassCount: z.number().int().nonnegative(),
  retryTokens: z.number().int().nonnegative(),
  durationMs: z.number().int().nonnegative(),
  costReceiptKind: z.enum(["actual", "estimate", "none"]),
  costUsd: z.number().finite().nonnegative().optional(),
});
export type TaskResourceTelemetry = z.infer<typeof taskResourceTelemetrySchema>;
