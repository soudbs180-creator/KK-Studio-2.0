import { z } from "zod";
import { assertConfigPayloadSafe } from "./configTools.ts";
import {
  isConnectionReady,
  type ProviderConnection,
} from "./providerConnections.ts";

/**
 * First-run onboarding contract for choosing the primary Agent.
 *
 * Pure domain layer: no React, no Tauri, no filesystem/network IO, no secrets.
 * Connection records themselves stay in providerConnections / kk_config_*;
 * this module only owns onboarding-specific state and a non-authoritative
 * projection of connection health for display.
 */

/** Same candidate order as docs/agent-backends.md; "none" means no healthy runtime. */
export const mainAgentIdSchema = z.enum([
  "codex",
  "workbuddy-acp",
  "antigravity-acp",
  "openai-compat",
  "local-openai-compat",
  "none",
]);
export type MainAgentId = z.infer<typeof mainAgentIdSchema>;

export const onboardingStateSchema = z.enum([
  "not_started",
  "deferred",
  "in_progress",
  "done",
]);
export type OnboardingState = z.infer<typeof onboardingStateSchema>;

/** First open and first login must converge on the same gate. */
export const onboardingTriggerSchema = z.enum(["first_open", "first_login"]);
export type OnboardingTrigger = z.infer<typeof onboardingTriggerSchema>;

export const onboardingEventSchema = z.enum([
  "start",
  "skip",
  "defer",
  "cancel",
  "connection_failed",
  "complete",
  "rerun",
]);
export type OnboardingEvent = z.infer<typeof onboardingEventSchema>;

export type OnboardingTransitionReason =
  | "accepted"
  | "invalid_transition"
  | "cancelled_step"
  | "connection_unhealthy"
  | "rerun";

export interface OnboardingTransition {
  state: OnboardingState;
  changed: boolean;
  reason: OnboardingTransitionReason;
}

const TRANSITIONS: Record<
  OnboardingState,
  Partial<Record<OnboardingEvent, OnboardingState>>
> = {
  not_started: { start: "in_progress", skip: "done", defer: "deferred" },
  deferred: { start: "in_progress", skip: "done" },
  in_progress: { complete: "done", skip: "done", defer: "deferred" },
  done: { rerun: "in_progress" },
};

/**
 * cancel / connection_failed never advance the wizard: a cancelled credential
 * prompt must not leave a half-configured state, and a failed connection test
 * must not be reported as success.
 */
export function transitionOnboarding(
  state: OnboardingState,
  event: OnboardingEvent,
): OnboardingTransition {
  if (event === "cancel" || event === "connection_failed") {
    return {
      state,
      changed: false,
      reason: event === "cancel" ? "cancelled_step" : "connection_unhealthy",
    };
  }
  const next = TRANSITIONS[state][event];
  if (!next) return { state, changed: false, reason: "invalid_transition" };
  return {
    state: next,
    changed: true,
    reason: event === "rerun" ? "rerun" : "accepted",
  };
}

export interface OnboardingGate {
  show: boolean;
  trigger: OnboardingTrigger;
  /** An unfinished wizard resumes instead of restarting. */
  resume: boolean;
}

export function evaluateOnboardingGate(
  state: OnboardingState,
  trigger: OnboardingTrigger,
): OnboardingGate {
  return { show: state !== "done", trigger, resume: state === "in_progress" };
}

/**
 * Display-only projection. It is derived from the authoritative
 * providerConnections state, never a second source of truth.
 */
export const onboardingConnectionViewSchema = z.enum([
  "available",
  "unavailable",
  "connected",
  "unhealthy",
  "exhausted",
  "cooldown",
  "cancelled",
  "unknown",
]);
export type OnboardingConnectionView = z.infer<
  typeof onboardingConnectionViewSchema
>;

export interface OnboardingConnectionProbe {
  detected: boolean;
  connection?: Pick<
    ProviderConnection,
    "state" | "cooldownUntil" | "verificationStatus"
  >;
  /** Result of kk_connection_test; undefined means not tested yet. */
  testOk?: boolean;
  quotaExhausted?: boolean;
  credentialCancelled?: boolean;
  now?: number;
}

export function deriveOnboardingConnectionView(
  probe: OnboardingConnectionProbe,
): OnboardingConnectionView {
  if (probe.credentialCancelled) return "cancelled";
  if (probe.quotaExhausted) return "exhausted";
  const connection = probe.connection;
  if (!connection) return probe.detected ? "available" : "unavailable";
  if (probe.testOk === false) return "unhealthy";
  const cooldownExpired =
    connection.state === "cooldown" &&
    isConnectionReady(connection, probe.now ?? Date.now());
  if (connection.state === "cooldown" && !cooldownExpired) return "cooldown";
  if (
    connection.state === "quarantined" ||
    connection.state === "disabled" ||
    connection.state === "degraded"
  )
    return "unhealthy";
  if (connection.state !== "active" && !cooldownExpired) return "unknown";
  // A cooldown expiry only permits another attempt (isConnectionReady), it is
  // not a fresh health probe. Require a successful test before showing success.
  if (probe.testOk !== true) return "unknown";
  // Unverified connections must never be displayed as a successful setup.
  if (connection.verificationStatus !== "verified") return "unknown";
  return "connected";
}

export function canDisplayConnectionSuccess(
  view: OnboardingConnectionView,
): boolean {
  return view === "connected";
}

/** Only a verified connection can be handed to the primary Agent. */
export function isConnectionViewUsable(
  view: OnboardingConnectionView,
): boolean {
  return view === "connected";
}

export const onboardingMcpClientIdSchema = z.enum([
  "claude-code-cli",
  "codex-cli",
  "gemini-cli",
  "antigravity",
  "opencode-cli",
  "kiro-cli",
  "claude-desktop",
]);
export type OnboardingMcpClientId = z.infer<typeof onboardingMcpClientIdSchema>;
export const ONBOARDING_MCP_CLIENT_IDS: readonly OnboardingMcpClientId[] =
  onboardingMcpClientIdSchema.options;

/**
 * Single onboarding config source. Only connection ids and client switches are
 * stored here; credentials live in the vault as credentialRef and connections
 * live in kk_config_*. Strict schema plus payload guard reject secret material.
 */
export const onboardingConfigSchema = z
  .object({
    revision: z.number().int().nonnegative().safe(),
    state: onboardingStateSchema,
    globalDefaultMainAgentId: mainAgentIdSchema,
    selectedConnectionId: z
      .string()
      .min(1)
      .max(120)
      .regex(/^[A-Za-z0-9_-]+$/)
      .optional(),
    inboundMcpClientIds: z.array(onboardingMcpClientIdSchema).max(7),
    updatedAt: z.string().datetime().optional(),
  })
  .strict();
export type OnboardingConfig = z.infer<typeof onboardingConfigSchema>;

/** "none" deliberately avoids claiming a configured Agent before probing. */
export const INITIAL_ONBOARDING_CONFIG: OnboardingConfig = {
  revision: 0,
  state: "not_started",
  globalDefaultMainAgentId: "none",
  inboundMcpClientIds: [],
};

export function assertOnboardingConfigSafe(
  value: unknown,
): asserts value is OnboardingConfig {
  assertConfigPayloadSafe(value);
  if (!onboardingConfigSchema.safeParse(value).success)
    throw new Error("ONBOARDING_INVALID_CONFIG");
}

export function applyOnboardingTransition(
  config: OnboardingConfig,
  event: OnboardingEvent,
): { config: OnboardingConfig; transition: OnboardingTransition } {
  assertOnboardingConfigSafe(config);
  const transition = transitionOnboarding(config.state, event);
  if (!transition.changed) return { config, transition };
  return {
    config: {
      ...config,
      state: transition.state,
      revision: config.revision + 1,
    },
    transition,
  };
}

export function selectGlobalMainAgent(
  config: OnboardingConfig,
  agentId: MainAgentId,
): OnboardingConfig {
  assertOnboardingConfigSafe(config);
  const parsed = mainAgentIdSchema.safeParse(agentId);
  if (!parsed.success) throw new Error("ONBOARDING_UNKNOWN_MAIN_AGENT");
  if (config.globalDefaultMainAgentId === parsed.data) return config;
  return {
    ...config,
    globalDefaultMainAgentId: parsed.data,
    revision: config.revision + 1,
  };
}

/** Idempotent switch intent; real client configs are written at startup. */
export function setInboundMcpIntent(
  config: OnboardingConfig,
  clientId: OnboardingMcpClientId,
  enabled: boolean,
): OnboardingConfig {
  assertOnboardingConfigSafe(config);
  const parsed = onboardingMcpClientIdSchema.safeParse(clientId);
  if (!parsed.success) throw new Error("ONBOARDING_UNKNOWN_MCP_CLIENT");
  const has = config.inboundMcpClientIds.includes(parsed.data);
  if (has === enabled) return config;
  const inboundMcpClientIds = enabled
    ? [...config.inboundMcpClientIds, parsed.data]
    : config.inboundMcpClientIds.filter((id) => id !== parsed.data);
  return { ...config, inboundMcpClientIds, revision: config.revision + 1 };
}

export interface OnboardingSummary {
  state: OnboardingState;
  mainAgentId: MainAgentId;
  verifiedConnections: number;
  unverifiedConnections: number;
  pendingMcpClients: number;
  /** Skipping the wizard is not the same as a successful configuration. */
  canReportConfigurationSuccess: boolean;
}

export function summarizeOnboarding(
  config: OnboardingConfig,
  views: readonly OnboardingConnectionView[],
): OnboardingSummary {
  assertOnboardingConfigSafe(config);
  const verifiedConnections = views.filter(
    (view) => view === "connected",
  ).length;
  const unverifiedConnections = views.filter((view) =>
    ["unknown", "unhealthy", "cancelled", "cooldown", "exhausted"].includes(
      view,
    ),
  ).length;
  return {
    state: config.state,
    mainAgentId: config.globalDefaultMainAgentId,
    verifiedConnections,
    unverifiedConnections,
    pendingMcpClients: config.inboundMcpClientIds.length,
    canReportConfigurationSuccess:
      verifiedConnections > 0 &&
      unverifiedConnections === 0 &&
      config.globalDefaultMainAgentId !== "none" &&
      config.state === "done",
  };
}
