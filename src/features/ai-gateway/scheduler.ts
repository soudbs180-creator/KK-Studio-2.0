/**
 * Channel scheduler: turns one logical request into an attempt sequence.
 *
 * Three rules drive every decision here.
 *
 * 1. A retry must target a *different* account. Retrying the same failing
 *    account wastes the user's money and delays the request.
 * 2. A non-retryable error aborts the whole dispatch. It describes the request,
 *    not the account, so another account would reject it identically while
 *    piling up risk signals on the platform.
 * 3. Once the first stream chunk reached the client, nothing may be retried:
 *    the client already has output, and a second attempt would duplicate it.
 */
import type {
  ChannelContext,
  ChannelRequestContext,
  GenerationInput,
  PollState,
  SubmitResult,
} from "./channels/adapter.ts";
import { ChannelNotApplicable } from "./channels/adapter.ts";
import {
  supportsOperation,
  type ChannelIndexEntry,
  type ChannelRegistry,
  type PublicModelDescriptor,
} from "./channels/registry.ts";
import type { NormalizedError } from "./errors.ts";
import { noChannelAvailable } from "./errors.ts";
import {
  orderGroupMembers,
  parseModelRouteRef,
  type RouteGroup,
} from "./providerPoolRouting.ts";
import { AccountPool } from "./accountPool.ts";
import {
  canScheduleLogicalChannel,
  resolveLogicalChannelKind,
  StageTrace,
  TransportCapabilityTracker,
  type CapabilitySource,
  type CandidateExclusionReason,
  type CandidateReadinessTier,
  type GatewayRevisionSnapshot,
  type GatewayRouteCandidateExplanation,
  type GatewayRoutePlan,
  type ModelFallbackPolicy,
  type ModelRouteReason,
  type PreviewCandidateState,
  type TransportDomainScope,
} from "./routePlan.ts";
import {
  type DualStickinessManager,
  StandardDualStickinessManager,
} from "../../domain/gatewayStickiness.ts";
import { type WaitingCandidate } from "../../domain/gatewayCooldown.ts";
import { GatewayCooldownScheduler } from "./cooldownQueue.ts";
import { registerGatewayAffinity } from "./affinityReset.ts";
import {
  orderByRouting,
  type RoutingRequest,
} from "../../domain/routingGroups.ts";
import {
  readGatewayPreferences,
  gatewaySettingsSchema,
  type GatewayPreferences,
  type GatewayRouteMode,
} from "./gatewayPreferences.ts";
import { GatewayLeasePool, GatewayLeaseBusy } from "./leases.ts";
import { assertCredentialRef } from "./credentials.ts";

export interface DispatchRequest {
  readonly model: string;
  readonly operation: string;
  readonly input: GenerationInput;
  readonly idempotencyKey: string;
  /** Sticky conversations keep talking to the same account for context quality. */
  readonly sessionId?: string;
  readonly resolveSecret: (
    credentialRef?: string,
  ) => Promise<string | undefined>;
  readonly signal?: AbortSignal;
  readonly onTextDelta?: (
    delta: string,
    channelId: string,
    attemptSignal?: AbortSignal,
  ) => void | Promise<void>;
  /** Set by the caller once the first chunk reached the client. */
  readonly streamStarted?: () => boolean;
  readonly routing?: RoutingRequest;
  readonly routeMode?: GatewayRouteMode;
  readonly channelId?: string;
  readonly fallbackPolicy?: ModelFallbackPolicy;
  readonly routeReason?: ModelRouteReason;
  readonly expectedPlan?: Pick<
    GatewayRoutePlan,
    | "registryRevision"
    | "catalogRevision"
    | "capabilityRevision"
    | "requestedModel"
    | "canonicalModel"
    | "operation"
    | "routeMode"
    | "directChannelId"
    | "selectedChannelId"
  >;
  readonly transportPreference?: "http" | "websocket" | "auto";
  readonly sessionIdForTrace?: string;
}

interface AttemptRequest extends DispatchRequest {
  readonly attempt: { tried: Set<string>; streamStarted: boolean };
}

/**
 * `SubmitResult` is a union, so this must be a type alias: an interface would
 * flatten it and both the `kind` discriminant and `assetBase64` would vanish.
 */
export type DispatchOutcome = SubmitResult & {
  readonly channelId: string;
  readonly downgradedFrom?: string;
  readonly fallbackPolicyId?: string;
};

export interface SchedulerOptions {
  readonly random?: () => number;
  readonly now?: () => number;
  /** Consecutive failures before an account is quarantined outright. */
  readonly quarantineThreshold?: number;
  readonly maxCooldownMs?: number;
  /** Optional named route groups (`group/<id>` selectors). */
  readonly routeGroups?: ReadonlyMap<string, RouteGroup>;
  readonly accountPools?:
    | ReadonlyMap<string, AccountPool>
    | Record<string, AccountPool>;
  readonly stickinessManager?: DualStickinessManager;
  readonly coolingWaitLimitMs?: number;
  readonly maxConcurrency?: number;
  readonly accountConcurrency?: number;
}

interface ChannelHealth {
  consecutiveFailures: number;
  cooldownUntil: number;
  quarantined: boolean;
  healthScore?: number;
}

const DEFAULT_QUARANTINE_THRESHOLD = 5;
const DEFAULT_MAX_COOLDOWN_MS = 30 * 60 * 1000;

/**
 * Per-account failure state. Vendor-supplied cooldown hints win over our own
 * exponential backoff: when Ark says "retry in 6 hours" because the balance is
 * empty, a locally computed 30 seconds would keep hammering a dead account.
 */
export class ChannelHealthTracker {
  readonly #health = new Map<string, ChannelHealth>();
  readonly #now: () => number;
  readonly #threshold: number;
  readonly #maxCooldownMs: number;

  constructor(options: SchedulerOptions = {}) {
    this.#now = options.now ?? Date.now;
    this.#threshold =
      options.quarantineThreshold ?? DEFAULT_QUARANTINE_THRESHOLD;
    this.#maxCooldownMs = options.maxCooldownMs ?? DEFAULT_MAX_COOLDOWN_MS;
  }

  state(channelId: string): ChannelHealth {
    const existing = this.#health.get(channelId);
    if (existing) return existing;
    const fresh: ChannelHealth = {
      consecutiveFailures: 0,
      cooldownUntil: 0,
      quarantined: false,
      healthScore: 100,
    };
    this.#health.set(channelId, fresh);
    return fresh;
  }

  isAvailable(channelId: string): boolean {
    const state = this.#health.get(channelId);
    if (!state) return true;
    if (state.quarantined) return false;
    return state.cooldownUntil <= this.#now();
  }

  recordSuccess(channelId: string): void {
    const state = this.state(channelId);
    state.consecutiveFailures = 0;
    state.cooldownUntil = 0;
    state.healthScore = Math.min(100, (state.healthScore ?? 100) + 5);
  }

  recordFailure(channelId: string, error: NormalizedError): void {
    const state = this.state(channelId);
    state.consecutiveFailures += 1;
    const penalty = error.errorClass === "RATE_LIMITED" ? 20 : 25;
    state.healthScore = Math.max(0, (state.healthScore ?? 100) - penalty);
    const backoff = Math.min(
      2 ** state.consecutiveFailures * 1000,
      this.#maxCooldownMs,
    );
    // A vendor hint is authoritative and is NOT capped: when a vendor says the
    // balance is empty for six hours, clamping to our own 30 minute ceiling would
    // resume hammering an account that cannot possibly succeed.
    const cooldown = error.cooldownMs ?? backoff;
    state.cooldownUntil = Math.max(state.cooldownUntil, this.#now() + cooldown);
    if (state.consecutiveFailures >= this.#threshold) state.quarantined = true;
  }

  healthScore(channelId: string): number {
    return this.state(channelId).healthScore ?? 100;
  }

  /** Clears quarantine after an operator or a successful probe re-enables it. */
  reset(channelId: string): void {
    this.#health.delete(channelId);
  }

  snapshot(): ReadonlyMap<string, ChannelHealth> {
    return new Map(this.#health);
  }
}

/** Wraps a normalized error in a real Error so stacks survive the throw. */
export function channelError(
  normalized: NormalizedError,
  message?: string,
): Error {
  return Object.assign(
    new Error(message ?? normalized.detail ?? normalized.errorClass),
    {
      normalized,
    },
  );
}

/** Recovers the classification from a throwable that crossed an adapter boundary. */
export function extractNormalized(error: unknown): NormalizedError {
  if (typeof error === "object" && error !== null) {
    const candidate = (error as { normalized?: unknown }).normalized;
    if (
      typeof candidate === "object" &&
      candidate !== null &&
      typeof (candidate as { errorClass?: unknown }).errorClass === "string" &&
      typeof (candidate as { retryable?: unknown }).retryable === "boolean"
    ) {
      return candidate as NormalizedError;
    }
  }
  return {
    errorClass: "UPSTREAM_ERROR",
    httpStatus: 502,
    retryable: false,
    detail:
      error instanceof Error ? error.message.slice(0, 200) : "unknown failure",
  };
}

function rateLimited(error: NormalizedError): boolean {
  return error.errorClass === "RATE_LIMITED" || error.httpStatus === 429;
}

function isNonAccountPenaltyFailure(
  error: unknown,
  normalized: NormalizedError,
  signal?: AbortSignal,
): boolean {
  if (signal?.aborted) return true;
  if (error instanceof Error && error.name === "AbortError") return true;
  if (normalized.httpStatus === 426) return true;
  if (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === "WS_UPGRADE_REJECTED"
  ) {
    return true;
  }
  return false;
}

function readChannelCapabilitySource(
  kind: ChannelRegistrationKind,
  explicitSource?: CapabilitySource,
): CapabilitySource {
  if (explicitSource) return explicitSource;
  if (kind === "official_api") return "official_catalog";
  if (kind === "openai_compatible") return "relay_declared";
  return "static_fallback";
}

type RegistryRegistration = ReturnType<
  ChannelRegistry["snapshot"]
>["registrations"][number];

function sortMatchedPreviewRegs<
  T extends { readonly reg: RegistryRegistration },
>(items: T[], routeReason: ModelRouteReason): T[] {
  return [...items].sort((a, b) => {
    const reasonA =
      routeReason !== "default" &&
      a.reg.supportedRouteReasons?.includes(routeReason)
        ? 1
        : 0;
    const reasonB =
      routeReason !== "default" &&
      b.reg.supportedRouteReasons?.includes(routeReason)
        ? 1
        : 0;
    if (reasonB !== reasonA) return reasonB - reasonA;
    return (
      b.reg.priority - a.reg.priority ||
      b.reg.weight - a.reg.weight ||
      a.reg.id.localeCompare(b.reg.id)
    );
  });
}

function resolveModelInMapping(
  mapping: Readonly<Record<string, string>>,
  requestedModel: string,
  fallbackPolicy?: ModelFallbackPolicy,
): string | undefined {
  if (mapping[requestedModel]) return mapping[requestedModel];
  for (const fallbackModel of fallbackPolicy?.allowedModels ?? []) {
    if (mapping[fallbackModel]) return mapping[fallbackModel];
  }
  return undefined;
}

type ChannelRegistrationKind = ChannelIndexEntry["kind"];

export class Scheduler {
  readonly #registry: ChannelRegistry;
  readonly #health: ChannelHealthTracker;
  readonly #random: () => number;
  readonly #now: () => number;
  readonly #routeGroups: ReadonlyMap<string, RouteGroup>;
  readonly #groupCursor = new Map<string, number>();
  readonly #stickiness: DualStickinessManager;
  readonly #accountStickiness: DualStickinessManager;
  readonly #cooldown: GatewayCooldownScheduler;
  readonly #accountPools = new Map<string, AccountPool>();
  readonly #accountHealth: ChannelHealthTracker;
  readonly #leases = new GatewayLeasePool();
  readonly #listeners = new Set<() => void>();
  readonly #transportTracker: TransportCapabilityTracker;
  readonly #scopedAccountCooldowns = new Map<string, number>();
  #preferences?: GatewayPreferences;

  constructor(registry: ChannelRegistry, options: SchedulerOptions = {}) {
    this.#registry = registry;
    this.#health = new ChannelHealthTracker(options);
    this.#accountHealth = new ChannelHealthTracker(options);
    this.#leases.configure(
      options.maxConcurrency ?? 4,
      options.accountConcurrency ?? 1,
    );
    this.#random = options.random ?? Math.random;
    this.#now = options.now ?? Date.now;
    this.#routeGroups = options.routeGroups ?? new Map();
    this.#transportTracker = new TransportCapabilityTracker(this.#now);
    this.#stickiness =
      options.stickinessManager ??
      new StandardDualStickinessManager({
        now: this.#now,
      });
    registerGatewayAffinity(this.#stickiness);
    this.#accountStickiness = new StandardDualStickinessManager({
      now: this.#now,
    });
    registerGatewayAffinity(this.#accountStickiness);
    this.#cooldown = new GatewayCooldownScheduler({
      now: this.#now,
      random: this.#random,
      maxWaitLimitMs: options.coolingWaitLimitMs ?? 20_000,
    });

    if (options.accountPools) {
      if (options.accountPools instanceof Map) {
        for (const [key, pool] of options.accountPools) {
          this.#accountPools.set(key, pool);
        }
      } else {
        for (const [key, pool] of Object.entries(options.accountPools)) {
          this.#accountPools.set(key, pool);
        }
      }
    }
  }

  /**
   * Resolves Codex++-style selectors into concrete channel candidates.
   * `provider/model` keeps only that channel; `group/*` expands via strategy.
   */
  resolveCandidates(model: string, operation: string): ChannelIndexEntry[] {
    const route = parseModelRouteRef(model);
    if (route.kind === "bare") {
      return this.#registry.candidates(route.model, operation);
    }
    if (route.kind === "provider") {
      return this.#registry
        .candidates(route.model, operation)
        .filter((entry) => entry.channelId === route.providerId);
    }
    const group = this.#routeGroups.get(route.groupId);
    if (!group) return [];
    const cursor = this.#groupCursor.get(route.groupId) ?? 0;
    const ordered = orderGroupMembers(group, {
      nowMs: this.#now(),
      roundRobinCursor: cursor,
      random: this.#random,
    });
    this.#groupCursor.set(route.groupId, cursor + 1);
    const resolved: ChannelIndexEntry[] = [];
    for (const member of ordered) {
      const matches = this.#registry
        .candidates(member.model, operation)
        .filter((entry) => entry.channelId === member.channelId);
      for (const entry of matches) {
        if (!resolved.some((item) => item.channelId === entry.channelId)) {
          resolved.push(entry);
        }
      }
    }
    return resolved;
  }

  registerAccountPool(
    keyOrPool: string | AccountPool,
    maybePool?: AccountPool,
  ): void {
    if (typeof keyOrPool === "string" && maybePool) {
      this.#accountPools.set(keyOrPool, maybePool);
    } else if (typeof keyOrPool !== "string") {
      this.#accountPools.set(keyOrPool.poolId, keyOrPool);
    }
  }

  accountPool(key?: string): AccountPool | undefined {
    if (!key) return undefined;
    return this.#accountPools.get(key);
  }

  health(): ChannelHealthTracker {
    return this.#health;
  }

  configureConcurrency(limit: number, accountLimit: number): void {
    this.#leases.configure(limit, accountLimit);
  }

  configureRouting(preferences: GatewayPreferences): void {
    const { cursor, ...settings } = preferences;
    this.#preferences = {
      ...gatewaySettingsSchema.parse(settings),
      cursor: Number.isSafeInteger(cursor) ? cursor : 0,
    };
  }

  preferences(): GatewayPreferences | undefined {
    return this.#preferences
      ? { ...this.#preferences }
      : readGatewayPreferences();
  }

  quota(credentialRef?: string) {
    return this.#leases.quota(credentialRef);
  }

  acquireLease(credentialRef: string): () => void {
    const row = this.accountStatus().find(
      (entry) => entry.credentialRef === assertCredentialRef(credentialRef),
    );
    if (!row || row.quarantined || row.retryAfterMs > 0)
      throw new GatewayLeaseBusy();
    return this.#leases.acquire(credentialRef);
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  #notify(): void {
    for (const listener of this.#listeners) {
      try {
        listener();
      } catch {
        this.#listeners.delete(listener);
      }
    }
  }

  accountStatus() {
    const refs = new Set<string>();
    for (const row of this.#registry.snapshot().registrations) {
      const pool =
        this.accountPool(row.id) ?? this.accountPool(row.credentialRef);
      if (pool)
        for (const entry of pool.entries()) refs.add(entry.credentialRef);
      else if (row.credentialRef)
        refs.add(assertCredentialRef(row.credentialRef));
    }
    const snapshot = this.#accountHealth.snapshot();
    return [...refs].map((credentialRef) => {
      const health = snapshot.get(credentialRef) ?? {
        healthScore: 100,
        quarantined: false,
        cooldownUntil: 0,
      };
      const pooled = [...this.#accountPools.values()]
        .flatMap((pool) => pool.entries())
        .filter((entry) => entry.credentialRef === credentialRef);
      const cooldownUntil = Math.max(
        health.cooldownUntil,
        ...pooled.map((entry) => entry.cooldownUntil),
      );
      return {
        credentialRef,
        healthScore: Math.min(
          health.healthScore ?? 100,
          ...pooled.map((entry) => entry.healthScore),
        ),
        quarantined: health.quarantined,
        retryAfterMs: Math.max(0, cooldownUntil - this.#now()),
        ...this.quota(credentialRef),
        vendorQuota: null,
      };
    });
  }

  reportAccountFailure(credentialRef: string, error: NormalizedError): void {
    assertCredentialRef(credentialRef);
    this.#accountHealth.recordFailure(credentialRef, error);
    for (const pool of new Set(this.#accountPools.values())) {
      if (
        !pool.entries().some((entry) => entry.credentialRef === credentialRef)
      )
        continue;
      if (rateLimited(error)) pool.record429(credentialRef, error.cooldownMs);
      else if (error.httpStatus >= 500)
        pool.record5xx(credentialRef, error.cooldownMs);
    }
    this.#notify();
  }

  stickiness(): DualStickinessManager {
    return this.#stickiness;
  }

  publicModels(): PublicModelDescriptor[] {
    return this.#registry.publicModels();
  }

  transportTracker(): TransportCapabilityTracker {
    return this.#transportTracker;
  }

  revisions(): GatewayRevisionSnapshot {
    return this.#registry.revisions();
  }

  #recordScopedAccountCooldown(
    accountId: string,
    channelId: string,
    model: string,
    cooldownMs: number,
  ): void {
    const key = `${accountId}::${channelId}::${model}`;
    const until = this.#now() + cooldownMs;
    this.#scopedAccountCooldowns.set(
      key,
      Math.max(this.#scopedAccountCooldowns.get(key) ?? 0, until),
    );
  }

  #isScopedAccountCoolingDown(
    accountId: string,
    channelId: string,
    model: string,
    now = this.#now(),
  ): boolean {
    const key = `${accountId}::${channelId}::${model}`;
    const until = this.#scopedAccountCooldowns.get(key);
    return Boolean(until && until > now);
  }

  /** Side-effect-free route preview: never mutates rotation, weights, leases, stickiness, or health. */
  previewRoutePlan(input: {
    readonly model: string;
    readonly operation: string;
    readonly sessionId?: string;
    readonly routeMode?: GatewayRouteMode;
    readonly channelId?: string;
    readonly fallbackPolicy?: ModelFallbackPolicy;
    readonly routeReason?: ModelRouteReason;
    readonly transportPreference?: "http" | "websocket" | "auto";
  }): GatewayRoutePlan {
    const preferences = this.preferences();
    const routeMode = input.routeMode ?? preferences?.routeMode ?? "pooled";
    const routeReason = input.routeReason ?? "default";
    const snapshot = this.#registry.snapshot();
    const revisions = this.#registry.revisions();
    const healthSnap = this.#health.snapshot();
    const now = this.#now();

    const explanations: GatewayRouteCandidateExplanation[] = [];
    const matchedRegs: Array<{
      reg: (typeof snapshot.registrations)[number];
      resolvedModel: string;
      capSource: CapabilitySource;
      accountId?: string;
    }> = [];

    for (const reg of snapshot.registrations) {
      const evaluated = this.#evaluatePreviewCandidate(
        reg,
        snapshot.states.get(reg.id),
        healthSnap.get(reg.id),
        now,
        {
          model: input.model,
          operation: input.operation,
          routeMode,
          channelId: input.channelId,
          fallbackPolicy: input.fallbackPolicy,
        },
      );
      explanations.push(evaluated.explanation);
      if (evaluated.eligible && evaluated.resolvedModel) {
        matchedRegs.push({
          reg,
          resolvedModel: evaluated.resolvedModel,
          capSource:
            evaluated.explanation.capabilitySource ??
            readChannelCapabilitySource(reg.kind, reg.capabilitySource),
          accountId: evaluated.accountId,
        });
      }
    }

    const chosen = sortMatchedPreviewRegs(matchedRegs, routeReason)[0];
    const fallbackUsed = Boolean(
      chosen && !(input.model in chosen.reg.modelMapping),
    );
    const preferredTransport = this.#resolvePreviewTransport(
      chosen?.reg,
      input.model,
      revisions.capabilityRevision,
      input.transportPreference,
    );

    const excluded = explanations.filter((item) => !item.eligible);
    return {
      requestedModel: input.model,
      canonicalModel: input.model,
      ...(chosen ? { resolvedProviderModel: chosen.resolvedModel } : {}),
      capabilitySource: chosen ? chosen.capSource : "static_fallback",
      operation: input.operation,
      routeMode,
      ...(input.channelId ? { directChannelId: input.channelId } : {}),
      routeReason,
      transport: preferredTransport,
      ...(chosen ? { selectedChannelId: chosen.reg.id } : {}),
      ...(chosen?.accountId ? { selectedAccountId: chosen.accountId } : {}),
      fallbackUsed,
      ...(fallbackUsed && input.fallbackPolicy
        ? { fallbackPolicyId: input.fallbackPolicy.id }
        : {}),
      ...(chosen ? {} : { noCapableReason: "NO_CAPABLE_CHANNEL" as const }),
      registryRevision: revisions.registryRevision,
      catalogRevision: revisions.catalogRevision,
      capabilityRevision: revisions.capabilityRevision,
      candidates: explanations,
      excludedCandidates: excluded,
      decisionReason: chosen
        ? `Selected ${chosen.reg.id} (priority=${chosen.reg.priority}, weight=${chosen.reg.weight}, fallback=${fallbackUsed})`
        : `No capable channel for model=${input.model} operation=${input.operation}`,
    };
  }

  #resolvePreviewTransport(
    reg:
      | ReturnType<ChannelRegistry["snapshot"]>["registrations"][number]
      | undefined,
    model: string,
    capabilityRevision: number,
    preference?: "http" | "websocket" | "auto",
  ): "http" | "websocket" {
    if (preference === "http") return "http";
    if (preference === "websocket") return "websocket";
    if (!reg) return "http";
    const logicalKind = resolveLogicalChannelKind({
      kind: reg.kind,
      logicalKind: reg.logicalKind,
      provider: reg.provider ?? reg.adapter.provider,
    });
    return this.#transportTracker.preferredTransport({
      provider: reg.provider ?? reg.adapter.provider,
      model,
      channelKind: logicalKind,
      capabilityRevision,
    });
  }

  #evaluatePreviewPool(
    pool: AccountPool,
    regId: string,
    requestedModel: string,
    now: number,
  ):
    | {
        readonly ok: true;
        readonly accountId: string;
        readonly stateClass: PreviewCandidateState;
      }
    | {
        readonly ok: false;
        readonly tier: CandidateReadinessTier;
        readonly reason: CandidateExclusionReason;
        readonly detail: string;
        readonly stateClass: PreviewCandidateState;
      } {
    if (!pool.circuitBreaker.peekCanExecute(now)) {
      return {
        ok: false,
        tier: "cooling_down",
        reason: "circuit_open",
        detail: "Pool circuit open",
        stateClass: "Cooling",
      };
    }
    const peeked = pool.peekCandidates(now);
    let sawBusy = false;
    for (const item of peeked) {
      const ref = item.entry.credentialRef;
      if (item.tier !== "ready") continue;
      if (!this.#accountHealth.isAvailable(ref)) continue;
      if (
        pool.isCoolingDownForModel(ref, regId, requestedModel, now) ||
        this.#isScopedAccountCoolingDown(ref, regId, requestedModel, now)
      ) {
        continue;
      }
      if (!this.#leases.available(ref)) {
        sawBusy = true;
        continue;
      }
      return {
        ok: true,
        accountId: item.entry.id ?? ref,
        stateClass: item.entry.lastUsedAt ? "WarmReady" : "StandbyReady",
      };
    }
    if (sawBusy) {
      return {
        ok: false,
        tier: "cooling_down",
        reason: "concurrency_busy",
        detail: "All pooled accounts busy",
        stateClass: "Busy",
      };
    }
    return {
      ok: false,
      tier: peeked[0]?.tier ?? "cooling_down",
      reason: "cooling_down",
      detail: "All pooled accounts unavailable",
      stateClass: "Cooling",
    };
  }

  #evaluatePreviewUnpooled(
    accountId: string,
    regId: string,
    model: string,
    now: number,
  ):
    | { readonly ok: true; readonly stateClass: PreviewCandidateState }
    | {
        readonly ok: false;
        readonly tier: CandidateReadinessTier;
        readonly reason: CandidateExclusionReason;
        readonly detail: string;
        readonly stateClass: PreviewCandidateState;
      } {
    if (
      !this.#accountHealth.isAvailable(accountId) ||
      this.#isScopedAccountCoolingDown(accountId, regId, model, now)
    ) {
      return {
        ok: false,
        tier: "cooling_down",
        reason: "cooling_down",
        detail: "Account in cooldown",
        stateClass: "Cooling",
      };
    }
    if (!this.#leases.available(accountId)) {
      return {
        ok: false,
        tier: "cooling_down",
        reason: "concurrency_busy",
        detail: "Account concurrency lease exhausted",
        stateClass: "Busy",
      };
    }
    return { ok: true, stateClass: "WarmAvailable" };
  }

  #evaluatePreviewCandidate(
    reg: ReturnType<ChannelRegistry["snapshot"]>["registrations"][number],
    regState: ReturnType<
      ChannelRegistry["snapshot"]
    >["states"] extends ReadonlyMap<string, infer S>
      ? S | undefined
      : never,
    channelHealth: ChannelHealth | undefined,
    now: number,
    criteria: {
      model: string;
      operation: string;
      routeMode: GatewayRouteMode;
      channelId?: string;
      fallbackPolicy?: ModelFallbackPolicy;
    },
  ): {
    eligible: boolean;
    resolvedModel?: string;
    accountId?: string;
    explanation: GatewayRouteCandidateExplanation;
  } {
    const provider = reg.provider ?? reg.adapter.provider;
    const logicalKind = resolveLogicalChannelKind({
      kind: reg.kind,
      logicalKind: reg.logicalKind,
      provider,
    });
    const capSource = readChannelCapabilitySource(
      reg.kind,
      reg.capabilitySource,
    );
    const exclude = (
      tier: CandidateReadinessTier,
      reason: CandidateExclusionReason,
      detail: string,
      stateClass?: PreviewCandidateState,
    ) => ({
      eligible: false,
      explanation: {
        channelId: reg.id,
        provider,
        logicalKind,
        readinessTier: tier,
        ...(stateClass ? { stateClass } : {}),
        eligible: false,
        reason,
        detail,
        capabilitySource: capSource,
      },
    });

    if (!reg.enabled || regState === "disabled") {
      return exclude("disabled", "disabled", "Channel is disabled");
    }
    if (regState === "quarantined" || channelHealth?.quarantined) {
      return exclude("disabled", "quarantined", "Channel is quarantined");
    }
    const modeCheck = canScheduleLogicalChannel(
      logicalKind,
      criteria.routeMode,
      reg.readiness,
    );
    if (!modeCheck.ok) {
      return exclude("disabled", modeCheck.reason, modeCheck.detail);
    }
    if (criteria.channelId && reg.id !== criteria.channelId) {
      return exclude("ready", "model_mismatch", "Channel id filter mismatch");
    }
    if (!supportsOperation(reg.capabilities, criteria.operation)) {
      return exclude(
        "disabled",
        "operation_unsupported",
        `Operation ${criteria.operation} not declared`,
      );
    }
    if (channelHealth && channelHealth.cooldownUntil > now) {
      return exclude(
        "cooling_down",
        "cooling_down",
        "Channel in cooldown",
        "Cooling",
      );
    }

    const effectivePolicy =
      criteria.fallbackPolicy?.allowModelSubstitution === false
        ? undefined
        : criteria.fallbackPolicy;
    const resolvedModel = resolveModelInMapping(
      reg.modelMapping,
      criteria.model,
      effectivePolicy,
    );
    if (!resolvedModel) {
      return exclude(
        "ready",
        "model_mismatch",
        `Model ${criteria.model} not mapped on ${reg.id}`,
      );
    }

    const pool =
      this.accountPool(reg.id) ?? this.accountPool(reg.credentialRef);
    let selectedAccountId: string | undefined = reg.credentialRef;
    let stateClass: PreviewCandidateState;
    if (pool) {
      const evaluated = this.#evaluatePreviewPool(
        pool,
        reg.id,
        criteria.model,
        now,
      );
      if (!evaluated.ok) {
        return exclude(
          evaluated.tier,
          evaluated.reason,
          evaluated.detail,
          evaluated.stateClass,
        );
      }
      selectedAccountId = evaluated.accountId;
      stateClass = evaluated.stateClass;
    } else {
      const accountId = reg.credentialRef ?? reg.id;
      const evaluated = this.#evaluatePreviewUnpooled(
        accountId,
        reg.id,
        criteria.model,
        now,
      );
      if (!evaluated.ok) {
        return exclude(
          evaluated.tier,
          evaluated.reason,
          evaluated.detail,
          evaluated.stateClass,
        );
      }
      stateClass = evaluated.stateClass;
    }

    return {
      eligible: true,
      resolvedModel,
      accountId: selectedAccountId,
      explanation: {
        channelId: reg.id,
        provider,
        logicalKind,
        readinessTier: "ready",
        stateClass,
        eligible: true,
        reason: "selected",
        resolvedProviderModel: resolvedModel,
        capabilitySource: capSource,
      },
    };
  }

  #assertExpectedPlanFresh(request: AttemptRequest): void {
    const expected = request.expectedPlan;
    if (!expected) return;
    const revs = this.#registry.revisions();
    const directChanged =
      (expected.directChannelId !== undefined &&
        expected.directChannelId !== request.channelId) ||
      (request.routeMode === "direct" &&
        request.channelId !== undefined &&
        expected.selectedChannelId !== undefined &&
        expected.selectedChannelId !== request.channelId);
    const stale =
      revs.registryRevision !== expected.registryRevision ||
      revs.catalogRevision !== expected.catalogRevision ||
      revs.capabilityRevision !== expected.capabilityRevision ||
      expected.requestedModel !== request.model ||
      expected.operation !== request.operation ||
      expected.routeMode !== request.routeMode ||
      directChanged;
    if (stale) {
      throw Object.assign(
        channelError(
          noChannelAvailable(
            `Stale route plan for ${request.model}; expected revision=${expected.registryRevision}, current=${revs.registryRevision}`,
          ),
        ),
        { code: "STALE_ROUTE_PLAN" },
      );
    }
  }

  #filterSchedulableCandidates(request: AttemptRequest): ChannelIndexEntry[] {
    const raw = this.#registry.candidates(request.model, request.operation);
    const mode = request.routeMode ?? "pooled";
    return raw.filter((entry) => {
      const logicalKind = resolveLogicalChannelKind({
        kind: entry.kind,
        logicalKind: entry.logicalKind,
        provider: entry.provider ?? entry.adapter.provider,
      });
      return canScheduleLogicalChannel(logicalKind, mode, entry.readiness).ok;
    });
  }

  /**
   * Ordered attempt plan for one request. Each generation steps down one
   * priority tier, so repeated failures degrade service quality instead of
   * hammering the same failing account. Within a tier, selection is weighted.
   */
  plan(
    model: string,
    operation: string,
    generation: number,
  ): ChannelIndexEntry[] {
    const tiers = this.#registry.tiers(
      this.resolveCandidates(model, operation),
    );
    if (!tiers.length) return [];
    // The last tier is reused once exhausted: a single-account setup must still
    // be able to retry its own account rather than fail with no attempt at all.
    const index = Math.min(generation, tiers.length - 1);
    return [this.#weightedPick(tiers[index]!)];
  }

  async dispatch(input: DispatchRequest): Promise<DispatchOutcome> {
    const trace = new StageTrace(this.#now);
    let dispatchError: unknown;
    trace.startStage("plan", this.#now());
    try {
      const preferences = this.preferences();
      const request: AttemptRequest = {
        ...input,
        routeMode: input.routeMode ?? preferences?.routeMode ?? "pooled",
        routing:
          input.routing ??
          (preferences
            ? { mode: preferences.mode, cursor: preferences.cursor }
            : undefined),
        attempt: { tried: new Set(), streamStarted: false },
      };
      request.signal?.throwIfAborted();
      this.#assertExpectedPlanFresh(request);

      const candidates = this.#filterSchedulableCandidates(request);
      const plan = this.#buildOrderedPlan(request, candidates);
      const ordered =
        request.routeMode === "direct"
          ? plan
              .filter(
                (entry) =>
                  !request.channelId || entry.channelId === request.channelId,
              )
              .slice(0, 1)
          : plan;
      trace.endStage("plan", this.#now());

      trace.startStage("dispatch", this.#now());
      const { outcome, lastError } = await this.#tryPrimaryCandidates(
        ordered,
        request,
      );
      if (outcome) return outcome;

      if (request.routeMode !== "direct" && !this.#streamStarted(request)) {
        if (request.fallbackPolicy?.allowedModels.length) {
          const explicitOutcome = await this.#tryExplicitFallbackPolicy(
            request,
            request.fallbackPolicy,
          );
          if (explicitOutcome) return explicitOutcome;
        }
        const fallbackOutcome = await this.#tryDowngradeChain(
          ordered[0],
          request,
        );
        if (fallbackOutcome) return fallbackOutcome;
        if (!request.signal?.aborted) {
          const coolingOutcome = await this.#tryCoolingQueueWait(
            ordered,
            request,
          );
          if (coolingOutcome) return coolingOutcome;
        }
      }

      request.signal?.throwIfAborted();
      throw (
        lastError ??
        channelError(noChannelAvailable(`No channel serves ${request.model}`))
      );
    } catch (error) {
      dispatchError = error;
      throw error;
    } finally {
      trace.finalize(this.#now(), dispatchError);
    }
  }

  #buildOrderedPlan(
    request: DispatchRequest,
    candidates: readonly ChannelIndexEntry[],
  ): ChannelIndexEntry[] {
    if (candidates.length === 0) return [];
    const pinnedRef = request.sessionId
      ? this.#stickiness.recall(request.sessionId)
      : undefined;
    const pinned = pinnedRef
      ? candidates.find((entry) => entry.channelId === pinnedRef.channelId)
      : undefined;

    const ordered: ChannelIndexEntry[] = [];
    if (pinned && this.#health.isAvailable(pinned.channelId))
      ordered.push(pinned);
    // Attempt 0 targets the top tier using only the already-filtered candidates.
    const generationOffset = ordered.length;
    const tiers = this.#registry.tiers(candidates);
    const limit = Math.max(tiers.length, 1);
    for (let index = 0; index < limit; index += 1) {
      if (!tiers.length) break;
      const tierIndex = Math.min(index + generationOffset, tiers.length - 1);
      const attempt = this.#weightedPick(tiers[tierIndex]!);
      if (ordered.some((entry) => entry.channelId === attempt.channelId))
        continue;
      ordered.push(attempt);
    }
    const saved = request.routing ? undefined : this.preferences();
    for (const entry of candidates) {
      if (!ordered.includes(entry)) ordered.push(entry);
    }
    const routing =
      request.routing ??
      (saved ? { mode: saved.mode, cursor: saved.cursor } : undefined);
    if (!routing) return ordered;
    const ranked = orderByRouting(
      ordered.map((entry) => ({
        id: entry.channelId,
        priority: entry.priority,
        weight: entry.weight,
      })),
      routing,
      this.#now(),
    );
    const byId = new Map(ordered.map((entry) => [entry.channelId, entry]));
    return ranked.map((entry) => byId.get(entry.id)!);
  }

  async #tryPrimaryCandidates(
    ordered: readonly ChannelIndexEntry[],
    request: AttemptRequest,
  ): Promise<{ outcome?: DispatchOutcome; lastError?: Error }> {
    let lastError: Error | undefined;
    for (let generation = 0; generation < ordered.length; generation += 1) {
      request.signal?.throwIfAborted();
      const entry = ordered[generation]!;
      if (!this.#isCandidateReady(entry)) continue;
      const context = this.#registry.contextFor(entry.channelId);
      if (!context) continue;
      try {
        const result = await this.#attempt(entry, context, request);
        request.signal?.throwIfAborted();
        if (this.#health.isAvailable(entry.channelId))
          this.#health.recordSuccess(entry.channelId);
        if (request.sessionId) {
          const topTiers = this.#registry.tiers(
            this.#registry.candidates(request.model, request.operation),
          );
          const topTierIds = new Set(
            topTiers[0]?.map((c) => c.channelId) ?? [],
          );
          const isFallback = generation > 0 || !topTierIds.has(entry.channelId);
          this.#stickiness.record(
            request.sessionId,
            {
              channelId: entry.channelId,
              upstreamModel:
                entry.modelMapping?.[request.model] ?? request.model,
            },
            { isFallback },
          );
        }
        return { outcome: { ...result, channelId: entry.channelId } };
      } catch (error) {
        request.signal?.throwIfAborted();
        if (error instanceof ChannelNotApplicable) continue;
        lastError =
          error instanceof Error
            ? error
            : channelError(extractNormalized(error));
        const normalized = extractNormalized(error);
        if (error instanceof GatewayLeaseBusy) continue;
        const skipMultiModelRateChannelPenalty =
          normalized.errorClass === "RATE_LIMITED" &&
          Object.keys(entry.modelMapping).length > 1;
        if (
          !isNonAccountPenaltyFailure(error, normalized, request.signal) &&
          !skipMultiModelRateChannelPenalty &&
          !this.accountPool(entry.channelId) &&
          !this.accountPool(entry.credentialRef)
        )
          this.#health.recordFailure(entry.channelId, normalized);
        // A pin that fails must be released even when the request then fails,
        // otherwise every later turn of that session re-picks the same account.
        this.#forgetPin(request.sessionId, entry.channelId);
        // The request itself is unacceptable: another account rejects it too.
        if (!normalized.retryable) throw lastError;
        // Output already reached the client; a retry would duplicate it.
        if (this.#streamStarted(request)) throw lastError;
      }
    }
    return { lastError };
  }

  #isCandidateReady(entry: ChannelIndexEntry): boolean {
    const pool =
      this.accountPool(entry.channelId) ??
      this.accountPool(entry.credentialRef);
    return pool
      ? pool.circuitBreaker.canExecute()
      : this.#health.isAvailable(entry.channelId);
  }

  async #tryExplicitFallbackPolicy(
    request: AttemptRequest,
    policy: ModelFallbackPolicy,
  ): Promise<DispatchOutcome | undefined> {
    if (
      policy.allowModelSubstitution === false ||
      policy.allowedModels.length === 0
    ) {
      return undefined;
    }
    const maxHops = policy.maxHops ?? policy.allowedModels.length;
    let hops = 0;
    for (const fallbackModel of policy.allowedModels) {
      if (hops >= maxHops) break;
      hops += 1;
      request.signal?.throwIfAborted();
      const fallbackCandidates = this.#registry
        .candidates(fallbackModel, request.operation)
        .filter((entry) => {
          const logicalKind = resolveLogicalChannelKind({
            kind: entry.kind,
            logicalKind: entry.logicalKind,
            provider: entry.provider ?? entry.adapter.provider,
          });
          return canScheduleLogicalChannel(
            logicalKind,
            request.routeMode ?? "pooled",
            entry.readiness,
          ).ok;
        });
      for (const fallbackEntry of fallbackCandidates) {
        if (!this.#isCandidateReady(fallbackEntry)) continue;
        const fallbackContext = this.#registry.contextFor(
          fallbackEntry.channelId,
        );
        if (!fallbackContext) continue;
        try {
          const fallbackResult = await this.#attempt(
            fallbackEntry,
            fallbackContext,
            {
              ...request,
              model: fallbackModel,
              input: {
                ...request.input,
                model: fallbackModel,
              },
            },
          );
          if (this.#health.isAvailable(fallbackEntry.channelId))
            this.#health.recordSuccess(fallbackEntry.channelId);
          return {
            ...fallbackResult,
            channelId: fallbackEntry.channelId,
            downgradedFrom: request.model,
            fallbackPolicyId: policy.id,
          };
        } catch (error) {
          request.signal?.throwIfAborted();
          if (
            error instanceof ChannelNotApplicable ||
            error instanceof GatewayLeaseBusy
          )
            continue;
          if (
            !extractNormalized(error).retryable ||
            this.#streamStarted(request)
          )
            throw error;
        }
      }
    }
    return undefined;
  }

  async #tryDowngradeChain(
    firstEntry: ChannelIndexEntry | undefined,
    request: AttemptRequest,
  ): Promise<DispatchOutcome | undefined> {
    const policy = request.fallbackPolicy;
    if (
      !policy ||
      policy.allowModelSubstitution === false ||
      policy.allowedModels.length === 0
    ) {
      return undefined;
    }
    const pool = firstEntry
      ? (this.accountPool(firstEntry.channelId) ??
        this.accountPool(firstEntry.credentialRef))
      : undefined;
    if (!pool || pool.downgradeChain.length === 0) return undefined;

    const allowed = new Set(policy.allowedModels);
    for (const fallbackModel of pool.downgradeChain) {
      if (!allowed.has(fallbackModel)) continue;
      request.signal?.throwIfAborted();
      const fallbackCandidates = this.#registry
        .candidates(fallbackModel, request.operation)
        .filter((entry) => {
          const logicalKind = resolveLogicalChannelKind({
            kind: entry.kind,
            logicalKind: entry.logicalKind,
            provider: entry.provider ?? entry.adapter.provider,
          });
          return canScheduleLogicalChannel(
            logicalKind,
            request.routeMode ?? "pooled",
            entry.readiness,
          ).ok;
        });
      for (const fallbackEntry of fallbackCandidates) {
        if (!this.#isCandidateReady(fallbackEntry)) continue;
        const fallbackContext = this.#registry.contextFor(
          fallbackEntry.channelId,
        );
        if (!fallbackContext) continue;
        try {
          const fallbackResult = await this.#attempt(
            fallbackEntry,
            fallbackContext,
            {
              ...request,
              model: fallbackModel,
              input: {
                ...request.input,
                model: fallbackModel,
              },
            },
          );
          if (this.#health.isAvailable(fallbackEntry.channelId))
            this.#health.recordSuccess(fallbackEntry.channelId);
          return {
            ...fallbackResult,
            channelId: fallbackEntry.channelId,
            downgradedFrom: request.model,
          };
        } catch (error) {
          request.signal?.throwIfAborted();
          if (
            error instanceof ChannelNotApplicable ||
            error instanceof GatewayLeaseBusy
          )
            continue;
          if (
            !extractNormalized(error).retryable ||
            this.#streamStarted(request)
          )
            throw error;
        }
      }
    }
    return undefined;
  }

  /**
   * Polls a job on the channel that owns it. Polling targets a known channel, so
   * it bypasses model filtering entirely; an unknown channel is a routing bug
   * rather than a transient 503.
   */
  async poll(
    channelId: string,
    providerJobId: string,
    request: Omit<DispatchRequest, "model" | "operation" | "input">,
  ): Promise<PollState> {
    const context = this.#registry.contextFor(channelId);
    if (!context)
      throw channelError(noChannelAvailable(`Unknown channel ${channelId}`));
    const adapter = this.#registry.adapterForContext(channelId);
    if (!adapter)
      throw channelError(
        noChannelAvailable(`No adapter for channel ${channelId}`),
      );
    const requestContext: ChannelRequestContext = {
      idempotencyKey: request.idempotencyKey,
      ...(request.signal ? { signal: request.signal } : {}),
      // Polling must resolve the secret through the channel's credential ref,
      // exactly like submit does. Passing the channel id here would look up a
      // key that does not exist in the vault and fail every poll with AUTH_INVALID.
      resolveSecret: () =>
        request.resolveSecret(this.#registry.credentialRefFor(channelId)),
    };
    try {
      return await adapter.poll(context, providerJobId, requestContext);
    } catch (error) {
      this.#health.recordFailure(channelId, extractNormalized(error));
      throw error;
    }
  }

  async #attempt(
    entry: ChannelIndexEntry,
    context: ChannelContext,
    request: AttemptRequest,
  ): Promise<SubmitResult> {
    const pool =
      this.accountPool(entry.channelId) ??
      this.accountPool(entry.credentialRef);

    if (!pool) {
      return this.#attemptWithCredential(
        entry,
        context,
        request,
        entry.credentialRef,
      );
    }

    let lastError: unknown;
    while (true) {
      request.signal?.throwIfAborted();
      const poolEntry = this.#pickPoolEntry(pool, entry, request);
      if (!poolEntry) throw lastError ?? new GatewayLeaseBusy();
      const credRef = poolEntry.credentialRef;
      const startTime = this.#now();
      try {
        const result = await this.#attemptWithCredential(
          entry,
          context,
          request,
          credRef,
        );
        if (credRef) pool.recordSuccess(credRef, this.#now() - startTime);
        return result;
      } catch (error) {
        request.signal?.throwIfAborted();
        lastError = error;
        if (
          request.routeMode !== "direct" &&
          extractNormalized(error).retryable &&
          !this.#streamStarted(request)
        )
          continue;
        throw error;
      }
    }
  }

  #pickPoolEntry(
    pool: AccountPool,
    entry: ChannelIndexEntry,
    request: AttemptRequest,
  ) {
    const now = this.#now();
    const excluded = new Set(request.attempt.tried);
    for (const row of pool.entries()) {
      if (
        !this.#accountHealth.isAvailable(row.credentialRef) ||
        !this.#leases.available(row.credentialRef) ||
        pool.isCoolingDownForModel(
          row.credentialRef,
          entry.channelId,
          request.model,
          now,
        ) ||
        this.#isScopedAccountCoolingDown(
          row.credentialRef,
          entry.channelId,
          request.model,
          now,
        )
      )
        excluded.add(row.credentialRef);
    }
    if (request.routeMode === "direct") {
      const direct =
        pool
          .entries()
          .find((row) => row.credentialRef === entry.credentialRef) ??
        pool.entries()[0];
      return direct && !excluded.has(direct.credentialRef) ? direct : undefined;
    }
    const pinned = request.sessionId
      ? this.#accountStickiness.recall(request.sessionId)?.channelId
      : undefined;
    const pinnedEntry = pool
      .entries()
      .find(
        (row) =>
          row.credentialRef === pinned && !excluded.has(row.credentialRef),
      );
    if (pinnedEntry) return pinnedEntry;
    const prefs = this.preferences();
    const routing =
      request.routing ??
      (prefs ? { mode: prefs.mode, cursor: prefs.cursor } : undefined);
    return routing
      ? pool.pickRouted(routing.mode, routing.cursor, excluded)
      : pool.pickNext(excluded);
  }

  #resolveAttemptTransport(
    entry: ChannelIndexEntry,
    request: AttemptRequest,
  ): {
    readonly scope: {
      provider: string;
      model: string;
      channelKind: ReturnType<typeof resolveLogicalChannelKind>;
      capabilityRevision: number;
    };
    readonly transport: "http" | "websocket";
  } {
    const provider = entry.provider ?? entry.adapter.provider;
    const channelKind = resolveLogicalChannelKind({
      kind: entry.kind,
      logicalKind: entry.logicalKind,
      provider,
    });
    const scope = {
      provider,
      model: request.model,
      channelKind,
      capabilityRevision: this.#registry.revisions().capabilityRevision,
    };
    if (request.transportPreference === "http") {
      return { scope, transport: "http" };
    }
    if (
      request.transportPreference === "websocket" ||
      request.transportPreference === "auto"
    ) {
      return {
        scope,
        transport: this.#transportTracker.preferredTransport(scope),
      };
    }
    return { scope, transport: "http" };
  }

  #isWsUpgradeFailure(error: unknown, normalized: NormalizedError): boolean {
    if (normalized.httpStatus === 426) return true;
    return (
      typeof error === "object" &&
      error !== null &&
      (error as { code?: unknown }).code === "WS_UPGRADE_REJECTED"
    );
  }

  async #invokeSubmitWithTransport(
    entry: ChannelIndexEntry,
    context: ChannelContext,
    request: AttemptRequest,
    credentialRef: string | undefined,
    accountId: string,
    transportInfo: {
      readonly scope: TransportDomainScope;
      readonly transport: "http" | "websocket";
    },
  ): Promise<SubmitResult> {
    const makeRequestContext = (
      transport: "http" | "websocket",
    ): ChannelRequestContext => ({
      idempotencyKey: `${request.idempotencyKey}:${context.channelId}`,
      transport,
      ...(request.signal ? { signal: request.signal } : {}),
      resolveSecret: async () => {
        request.signal?.throwIfAborted();
        const secret = await request.resolveSecret(credentialRef);
        request.signal?.throwIfAborted();
        return secret;
      },
      ...(request.onTextDelta
        ? {
            onTextDelta: async (delta: string, attemptSignal?: AbortSignal) => {
              request.signal?.throwIfAborted();
              attemptSignal?.throwIfAborted();
              request.attempt.streamStarted = true;
              await request.onTextDelta!(
                delta,
                context.channelId,
                attemptSignal,
              );
              request.signal?.throwIfAborted();
              attemptSignal?.throwIfAborted();
            },
          }
        : {}),
    });

    const activeTransport = transportInfo.transport;
    if (activeTransport !== "websocket") {
      return entry.adapter.submit(
        context,
        request.input,
        makeRequestContext("http"),
      );
    }

    const wsConnId = `ws:${entry.channelId}:${accountId}`;
    if (this.#transportTracker.connectionState(wsConnId) === "unknown") {
      this.#transportTracker.openConnection(wsConnId);
    }
    this.#transportTracker.enterLane(wsConnId);
    try {
      return await entry.adapter.submit(
        context,
        request.input,
        makeRequestContext("websocket"),
      );
    } catch (error) {
      const normalized = extractNormalized(error);
      if (this.#isWsUpgradeFailure(error, normalized)) {
        this.#transportTracker.markWsUnsupported(transportInfo.scope, {
          connectionId: wsConnId,
          classification: "domain_ws_unsupported",
        });
        if (!this.#streamStarted(request)) {
          return await entry.adapter.submit(
            context,
            request.input,
            makeRequestContext("http"),
          );
        }
      }
      throw error;
    } finally {
      this.#transportTracker.leaveLane(wsConnId);
    }
  }

  #recordFailureOutcome(
    accountId: string,
    entry: ChannelIndexEntry,
    model: string,
    normalized: NormalizedError,
  ): void {
    if (
      normalized.errorClass === "RATE_LIMITED" &&
      Object.keys(entry.modelMapping).length > 1
    ) {
      const cooldownMs = normalized.cooldownMs ?? 60_000;
      this.#recordScopedAccountCooldown(
        accountId,
        entry.channelId,
        model,
        cooldownMs,
      );
      for (const pool of new Set(this.#accountPools.values())) {
        if (!pool.entries().some((item) => item.credentialRef === accountId)) {
          continue;
        }
        pool.recordScoped429(
          accountId,
          entry.channelId,
          model,
          normalized.cooldownMs,
        );
      }
      this.#notify();
      return;
    }
    this.reportAccountFailure(accountId, normalized);
  }

  async #attemptWithCredential(
    entry: ChannelIndexEntry,
    context: ChannelContext,
    request: AttemptRequest,
    credentialRef?: string,
  ): Promise<SubmitResult> {
    request.signal?.throwIfAborted();
    const accountId = credentialRef ?? entry.channelId;
    const now = this.#now();
    if (
      request.attempt.tried.has(accountId) ||
      !this.#accountHealth.isAvailable(accountId) ||
      this.#isScopedAccountCoolingDown(
        accountId,
        entry.channelId,
        request.model,
        now,
      )
    )
      throw new ChannelNotApplicable("gateway.account-unavailable");
    const release = this.#leases.acquire(accountId);
    request.attempt.tried.add(accountId);
    const transportInfo = this.#resolveAttemptTransport(entry, request);
    try {
      const result = await this.#invokeSubmitWithTransport(
        entry,
        context,
        request,
        credentialRef,
        accountId,
        transportInfo,
      );
      request.signal?.throwIfAborted();
      if (this.#accountHealth.isAvailable(accountId))
        this.#accountHealth.recordSuccess(accountId);
      if (request.sessionId)
        this.#accountStickiness.record(
          request.sessionId,
          { channelId: accountId, upstreamModel: request.model },
          { isFallback: request.attempt.tried.size > 1 },
        );
      return result;
    } catch (error) {
      request.signal?.throwIfAborted();
      if (
        request.sessionId &&
        this.#accountStickiness.recall(request.sessionId)?.channelId ===
          accountId
      )
        this.#accountStickiness.forget(request.sessionId);
      if (!(error instanceof ChannelNotApplicable)) {
        const normalized = extractNormalized(error);
        if (!isNonAccountPenaltyFailure(error, normalized, request.signal)) {
          this.#recordFailureOutcome(
            accountId,
            entry,
            request.model,
            normalized,
          );
        }
      }
      throw error;
    } finally {
      release();
      this.#notify();
    }
  }

  #weightedPick(entries: readonly ChannelIndexEntry[]): ChannelIndexEntry {
    if (entries.length === 1) return entries[0]!;
    // Smooth weighted round-robin: total weight is offset by a constant so a
    // single-entry tier still receives traffic proportional to its weight.
    const total = entries.reduce(
      (sum, entry) => sum + Math.max(entry.weight, 0) + 10,
      0,
    );
    let cursor = this.#random() * total;
    for (const entry of entries) {
      cursor -= Math.max(entry.weight, 0) + 10;
      if (cursor <= 0) return entry;
    }
    return entries[entries.length - 1]!;
  }

  #forgetPin(sessionId: string | undefined, channelId: string): void {
    if (!sessionId) return;
    const current = this.#stickiness.recall(sessionId);
    if (current?.channelId === channelId) {
      this.#stickiness.forget(sessionId);
    }
  }

  async #tryCoolingQueueWait(
    ordered: readonly ChannelIndexEntry[],
    request: AttemptRequest,
  ): Promise<DispatchOutcome | undefined> {
    const now = this.#now();
    const waitingCandidates: WaitingCandidate[] = [];

    for (const entry of ordered) {
      const pool =
        this.accountPool(entry.channelId) ??
        this.accountPool(entry.credentialRef);
      const channelHealth = this.#health.state(entry.channelId);
      const accounts = pool
        ? pool.entries()
        : [
            {
              credentialRef: entry.credentialRef ?? entry.channelId,
              cooldownUntil: channelHealth.cooldownUntil,
              consecutive429: channelHealth.consecutiveFailures,
            },
          ];
      for (const account of accounts) {
        const shared = this.#accountHealth.state(account.credentialRef);
        const cooldownUntil = Math.max(
          account.cooldownUntil,
          shared.cooldownUntil,
        );
        if (
          request.attempt.tried.has(account.credentialRef) ||
          shared.quarantined ||
          cooldownUntil <= now
        )
          continue;
        waitingCandidates.push({
          accountId: account.credentialRef,
          availableAfterMs: cooldownUntil - now,
          reason: "RATE_LIMITED",
          consecutiveFailures: account.consecutive429,
        });
      }
    }

    if (
      !(await this.#cooldown.waitForRecovery(waitingCandidates, request.signal))
    ) {
      return undefined; // Exceeds wait limit threshold; proceed to error
    }
    request.signal?.throwIfAborted();

    // Re-attempt primary candidates after cooling recovery
    const retry = await this.#tryPrimaryCandidates(ordered, request);
    return retry.outcome;
  }

  #streamStarted(request: AttemptRequest): boolean {
    return (
      request.attempt.streamStarted || (request.streamStarted?.() ?? false)
    );
  }
}
