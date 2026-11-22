import type { ChannelKind } from "./channels/adapter.ts";
import type { GatewayRouteMode } from "./gatewayPreferences.ts";

export type LogicalChannelKind =
  | "official_api"
  | "relay_api"
  | "cli_backend"
  | "web_session"
  | "local_service";

export type CapabilitySource =
  | "user_declared"
  | "official_catalog"
  | "relay_declared"
  | "provider_discovered"
  | "static_fallback";

export type ModelRouteReason =
  | "default"
  | "thinking"
  | "vision"
  | "Coding"
  | "Background_SubAgent"
  | "compact"
  | "search";

export interface ModelFallbackPolicy {
  readonly id: string;
  readonly allowedModels: readonly string[];
  readonly allowModelSubstitution?: boolean;
  readonly maxHops?: number;
}

export type CandidateReadinessTier =
  "ready" | "cooling_down" | "quota_exhausted" | "auth_invalid" | "disabled";

export type PreviewCandidateState =
  "WarmReady" | "WarmAvailable" | "StandbyReady" | "Busy" | "Cooling";

export type CandidateExclusionReason =
  | "disabled"
  | "quarantined"
  | "cooling_down"
  | "quota_exhausted"
  | "auth_invalid"
  | "model_mismatch"
  | "operation_unsupported"
  | "direct_only_violation"
  | "runtime_not_ready"
  | "circuit_open"
  | "concurrency_busy"
  | "transport_unsupported"
  | "route_reason_mismatch";

export interface ChannelRuntimeReadiness {
  readonly installed?: boolean;
  readonly authenticated?: boolean;
  readonly runtimeReady?: boolean;
}

export interface GatewayRevisionSnapshot {
  readonly registryRevision: number;
  readonly catalogRevision: number;
  readonly capabilityRevision: number;
}

export interface GatewayRouteCandidateExplanation {
  readonly channelId: string;
  readonly provider: string;
  readonly logicalKind: LogicalChannelKind;
  readonly readinessTier: CandidateReadinessTier;
  readonly stateClass?: PreviewCandidateState;
  readonly eligible: boolean;
  readonly reason?: CandidateExclusionReason | "selected";
  readonly detail?: string;
  readonly resolvedProviderModel?: string;
  readonly capabilitySource?: CapabilitySource;
}

export interface GatewayRoutePlan {
  readonly requestedModel: string;
  readonly canonicalModel: string;
  readonly resolvedProviderModel?: string;
  readonly capabilitySource: CapabilitySource;
  readonly operation: string;
  readonly routeMode: GatewayRouteMode;
  readonly directChannelId?: string;
  readonly routeReason: ModelRouteReason;
  readonly transport: "http" | "websocket";
  readonly selectedChannelId?: string;
  readonly selectedAccountId?: string;
  readonly fallbackUsed: boolean;
  readonly fallbackPolicyId?: string;
  readonly noCapableReason?: "NO_CAPABLE_CHANNEL";
  readonly registryRevision: number;
  readonly catalogRevision: number;
  readonly capabilityRevision: number;
  readonly candidates: readonly GatewayRouteCandidateExplanation[];
  readonly excludedCandidates: readonly GatewayRouteCandidateExplanation[];
  readonly decisionReason: string;
}

export interface PublicGatewayRoutePlan {
  readonly requestedModel: string;
  readonly canonicalModel: string;
  readonly resolvedProviderModel?: string;
  readonly capabilitySource: CapabilitySource;
  readonly operation: string;
  readonly routeMode: GatewayRouteMode;
  readonly directChannelId?: string;
  readonly routeReason: ModelRouteReason;
  readonly transport: "http" | "websocket";
  readonly selectedChannelId?: string;
  readonly fallbackUsed: boolean;
  readonly fallbackPolicyId?: string;
  readonly noCapableReason?: "NO_CAPABLE_CHANNEL";
  readonly registryRevision: number;
  readonly catalogRevision: number;
  readonly capabilityRevision: number;
  readonly excludedCandidates: readonly GatewayRouteCandidateExplanation[];
  readonly decisionReason: string;
}

export function resolveLogicalChannelKind(input: {
  readonly kind: ChannelKind;
  readonly logicalKind?: LogicalChannelKind;
  readonly provider?: string;
}): LogicalChannelKind {
  if (input.logicalKind) return input.logicalKind;
  const provider = (input.provider ?? "").toLowerCase();
  if (input.kind === "local" || provider.includes("comfy")) {
    return "local_service";
  }
  if (input.kind === "openai_compatible") {
    return "relay_api";
  }
  if (provider.includes("cli")) {
    return "cli_backend";
  }
  return "official_api";
}

export function canScheduleLogicalChannel(
  logicalKind: LogicalChannelKind,
  routeMode: GatewayRouteMode,
  readiness?: ChannelRuntimeReadiness,
):
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reason: CandidateExclusionReason;
      readonly detail: string;
    } {
  if (
    readiness &&
    (readiness.installed === false ||
      readiness.authenticated === false ||
      readiness.runtimeReady === false)
  ) {
    return {
      ok: false,
      reason: "runtime_not_ready",
      detail: "Channel failed installed/authenticated/runtimeReady check",
    };
  }
  if (logicalKind === "cli_backend" || logicalKind === "web_session") {
    if (
      !readiness ||
      readiness.installed !== true ||
      readiness.authenticated !== true ||
      readiness.runtimeReady !== true
    ) {
      return {
        ok: false,
        reason: "runtime_not_ready",
        detail: `${logicalKind} requires positive installed, authenticated, and runtimeReady evidence`,
      };
    }
    if (routeMode !== "direct") {
      return {
        ok: false,
        reason: "direct_only_violation",
        detail: `${logicalKind} is direct-only and cannot enter pooled scheduling`,
      };
    }
  }
  return { ok: true };
}

export function clampPromptCacheKey(rawKey: string): string {
  const sanitized = rawKey.replace(/[^A-Za-z0-9_-]/g, "_").replace(/_+/g, "_");
  const trimmed = sanitized.slice(0, 64);
  return trimmed.length > 0 ? trimmed : "kk_cache";
}

export function toPublicRoutePlan(
  plan: GatewayRoutePlan,
): PublicGatewayRoutePlan {
  return {
    requestedModel: plan.requestedModel,
    canonicalModel: plan.canonicalModel,
    ...(plan.resolvedProviderModel === undefined
      ? {}
      : { resolvedProviderModel: plan.resolvedProviderModel }),
    capabilitySource: plan.capabilitySource,
    operation: plan.operation,
    routeMode: plan.routeMode,
    ...(plan.directChannelId === undefined
      ? {}
      : { directChannelId: plan.directChannelId }),
    routeReason: plan.routeReason,
    transport: plan.transport,
    ...(plan.selectedChannelId === undefined
      ? {}
      : { selectedChannelId: plan.selectedChannelId }),
    fallbackUsed: plan.fallbackUsed,
    ...(plan.fallbackPolicyId === undefined
      ? {}
      : { fallbackPolicyId: plan.fallbackPolicyId }),
    ...(plan.noCapableReason === undefined
      ? {}
      : { noCapableReason: plan.noCapableReason }),
    registryRevision: plan.registryRevision,
    catalogRevision: plan.catalogRevision,
    capabilityRevision: plan.capabilityRevision,
    excludedCandidates: plan.excludedCandidates.map((item) => ({
      channelId: item.channelId,
      provider: item.provider,
      logicalKind: item.logicalKind,
      readinessTier: item.readinessTier,
      ...(item.stateClass === undefined ? {} : { stateClass: item.stateClass }),
      eligible: item.eligible,
      ...(item.reason === undefined ? {} : { reason: item.reason }),
      ...(item.detail === undefined ? {} : { detail: item.detail }),
      ...(item.capabilitySource === undefined
        ? {}
        : { capabilitySource: item.capabilitySource }),
    })),
    decisionReason: plan.decisionReason,
  };
}

export type TransportFallbackClassification =
  "request_http_only" | "domain_ws_unsupported";

export interface TransportDomainScope {
  readonly provider: string;
  readonly model: string;
  readonly channelKind: ChannelKind | LogicalChannelKind;
  readonly capabilityRevision: number;
}

interface TransportCooldownRecord {
  readonly until: number;
  readonly classification: TransportFallbackClassification;
}

interface ConnectionLaneRecord {
  draining: boolean;
  activeLanes: number;
  closed: boolean;
}

const DEFAULT_WS_DOMAIN_COOLDOWN_MS = 5 * 60 * 1000;

export class TransportCapabilityTracker {
  readonly #now: () => number;
  readonly #domainCooldowns = new Map<string, TransportCooldownRecord>();
  readonly #connections = new Map<string, ConnectionLaneRecord>();

  constructor(now: () => number = Date.now) {
    this.#now = now;
  }

  #scopeKey(scope: TransportDomainScope): string {
    return `${scope.provider}::${scope.model}::${scope.channelKind}::${scope.capabilityRevision}`;
  }

  openConnection(connectionId: string): void {
    this.#connections.set(connectionId, {
      draining: false,
      activeLanes: 0,
      closed: false,
    });
  }

  enterLane(connectionId: string): boolean {
    const conn = this.#connections.get(connectionId);
    if (!conn || conn.draining || conn.closed) return false;
    conn.activeLanes += 1;
    return true;
  }

  leaveLane(connectionId: string): void {
    const conn = this.#connections.get(connectionId);
    if (!conn) return;
    conn.activeLanes = Math.max(0, conn.activeLanes - 1);
    if (conn.draining && conn.activeLanes === 0) {
      conn.closed = true;
    }
  }

  canAcceptNewLane(connectionId: string): boolean {
    const conn = this.#connections.get(connectionId);
    return Boolean(conn && !conn.draining && !conn.closed);
  }

  connectionState(
    connectionId: string,
  ): "open" | "draining" | "closed" | "unknown" {
    const conn = this.#connections.get(connectionId);
    if (!conn) return "unknown";
    if (conn.closed) return "closed";
    if (conn.draining) return "draining";
    return "open";
  }

  markWsUnsupported(
    scope: TransportDomainScope,
    options: {
      readonly connectionId?: string;
      readonly classification?: TransportFallbackClassification;
      readonly cooldownMs?: number;
    } = {},
  ): void {
    const classification = options.classification ?? "domain_ws_unsupported";
    if (options.connectionId) {
      const conn = this.#connections.get(options.connectionId);
      if (conn) {
        conn.draining = true;
        if (conn.activeLanes === 0) conn.closed = true;
      }
    }
    if (classification === "domain_ws_unsupported") {
      const cooldownMs = Math.max(
        1_000,
        options.cooldownMs ?? DEFAULT_WS_DOMAIN_COOLDOWN_MS,
      );
      this.#domainCooldowns.set(this.#scopeKey(scope), {
        until: this.#now() + cooldownMs,
        classification,
      });
    }
  }

  preferredTransport(
    scope: TransportDomainScope,
    requestHttpOnly = false,
  ): "http" | "websocket" {
    if (requestHttpOnly) return "http";
    const key = this.#scopeKey(scope);
    const record = this.#domainCooldowns.get(key);
    if (!record || record.until <= this.#now()) return "websocket";
    return "http";
  }

  lastReason(
    scope: TransportDomainScope,
  ): TransportFallbackClassification | undefined {
    const key = this.#scopeKey(scope);
    const record = this.#domainCooldowns.get(key);
    if (!record || record.until <= this.#now()) return undefined;
    return record.classification;
  }

  clearExpired(): void {
    const now = this.#now();
    for (const [key, value] of this.#domainCooldowns.entries()) {
      if (value.until <= now) this.#domainCooldowns.delete(key);
    }
  }
}

export interface StageSpan {
  readonly stage: string;
  readonly startedAt: number;
  readonly endedAt?: number;
  readonly durationMs?: number;
  readonly status: "running" | "completed" | "failed";
  readonly errorDetail?: string;
}

export class StageTrace {
  readonly #spans: StageSpan[] = [];
  readonly #now: () => number;

  constructor(now: () => number = Date.now) {
    this.#now = now;
  }

  startStage(stage: string, atMs?: number): void {
    const startedAt = atMs ?? this.#now();
    this.#spans.push({ stage, startedAt, status: "running" });
  }

  endStage(stage: string, atMs?: number): void {
    const endedAt = atMs ?? this.#now();
    for (let i = this.#spans.length - 1; i >= 0; i -= 1) {
      const span = this.#spans[i]!;
      if (span.stage === stage && span.status === "running") {
        this.#spans[i] = {
          ...span,
          endedAt,
          durationMs: Math.max(0, endedAt - span.startedAt),
          status: "completed",
        };
        return;
      }
    }
  }

  failCurrentStage(atMs?: number, error?: unknown): void {
    const endedAt = atMs ?? this.#now();
    const errorDetail =
      error instanceof Error ? error.message.slice(0, 200) : undefined;
    for (let i = this.#spans.length - 1; i >= 0; i -= 1) {
      const span = this.#spans[i]!;
      if (span.status === "running") {
        this.#spans[i] = {
          ...span,
          endedAt,
          durationMs: Math.max(0, endedAt - span.startedAt),
          status: "failed",
          ...(errorDetail ? { errorDetail } : {}),
        };
      }
    }
  }

  finalize(atMs?: number, error?: unknown): void {
    if (error !== undefined) {
      this.failCurrentStage(atMs, error);
      return;
    }
    const endedAt = atMs ?? this.#now();
    for (let i = this.#spans.length - 1; i >= 0; i -= 1) {
      const span = this.#spans[i]!;
      if (span.status === "running") {
        this.#spans[i] = {
          ...span,
          endedAt,
          durationMs: Math.max(0, endedAt - span.startedAt),
          status: "completed",
        };
      }
    }
  }

  spans(): readonly StageSpan[] {
    return [...this.#spans];
  }
}
