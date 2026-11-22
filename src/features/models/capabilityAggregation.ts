import {
  apiMenuEntries,
  type Entry,
  type RelayCandidate,
} from "./modelMenuEntries.ts";
import type { ModelSelection, ModelKind } from "../../domain/modelSelection.ts";
import {
  canScheduleLogicalChannel,
  clampPromptCacheKey,
  resolveLogicalChannelKind,
  supportsOperation,
  type CapabilitySource,
  type ChannelRegistry,
  type ChannelIndexEntry,
  type GatewayRouteCandidateExplanation,
  type ModelFallbackPolicy,
  type ModelRouteReason,
} from "../ai-gateway/index.ts";
import type { Scheduler, ChannelHealthTracker } from "../ai-gateway/index.ts";
import {
  isConnectionReady,
  type ProviderConnection,
} from "../../domain/providerConnections.ts";
import { modelSelectionId } from "./modelSelection.ts";
import {
  enabledModelsForConnection,
  getConnectionPrefs,
} from "../../integrations/providers/modelCatalogPreferences.ts";
import { type ModelCatalog } from "./modelCatalog.ts";
import { modelSearchTerms } from "./modelFamilies.ts";
import { searchModels } from "./modelSearch.ts";
import { getProbeMetric } from "./modelProbeStore.ts";
import {
  aggregateGlobalModelCapabilities,
  type DeduplicateGlobalOptions,
} from "./modelDeduplication.ts";

export type UserCapability = "chat" | "image";

export type ChatSubCategory =
  "main_agent" | "reasoning" | "sub_agent" | "general_chat";

export const AUTO_ROUTING_MODEL = "auto";
export const AUTO_ROUTING_LABEL = "自动调配 (Auto-Routing)";
export const AUTO_ROUTING_DETAIL =
  "系统根据服务商优先级与健康延迟自动选路，支持无感故障转移";
export const AUTO_ROUTING_BADGE = "智能调度";

export interface AggregatedCandidateConnection {
  connectionId: string;
  connectionName: string;
  channelType?: string;
  priority: number;
  weight: number;
  state: "active" | "disabled" | "quarantined";
  latencyMs?: number;
  healthScore: number;
  isAvailable: boolean;
}

export interface AggregatedModelEntry extends Entry {
  canonicalId: string;
  capability: UserCapability;
  kind: ModelKind;
  isAutoRouting?: boolean;
  subCategory?: ChatSubCategory | "image_generation";
  candidates?: RelayCandidate[];
  redundancyCount?: number;
  healthScore?: number;
  bestLatencyMs?: number;
  statusText?: string;
}

/**
 * Checks whether a model selection represents auto-routing mode.
 */
export function isAutoRouting(selection?: ModelSelection): boolean {
  if (!selection || selection.connectionId || selection.source !== "api")
    return false;
  return (
    selection.model === AUTO_ROUTING_MODEL ||
    selection.model === "auto-routing" ||
    selection.displayName === AUTO_ROUTING_LABEL ||
    (typeof selection.displayName === "string" &&
      selection.displayName.includes("自动调配"))
  );
}

/**
 * Creates an authoritative ModelSelection object for auto-routing mode.
 */
export function createAutoRoutingSelection(
  capability: UserCapability,
): ModelSelection {
  return {
    source: "api",
    model: AUTO_ROUTING_MODEL,
    displayName: AUTO_ROUTING_LABEL,
    effectiveModel: AUTO_ROUTING_LABEL,
    kind: capability === "chat" ? "text" : "image",
  };
}

/**
 * Classifies model kind and ID into user-facing capability quadrant.
 */
export function classifyCapability(
  kind?: ModelKind,
  modelId = "",
): UserCapability {
  if (kind === "image") return "image";
  if (kind === "text") return "chat";
  const id = modelId.toLowerCase();
  if (
    id.includes("dall-e") ||
    id.includes("flux") ||
    id.includes("imagen") ||
    id.includes("stable-diffusion") ||
    id.includes("sdxl") ||
    id.includes("sd-") ||
    id.includes("comfy") ||
    id.includes("midjourney") ||
    id.includes("cogview") ||
    id.includes("kolors")
  ) {
    return "image";
  }
  return "chat";
}

/**
 * Sub-categorizes chat models into main agent, reasoning (o1/o3/R1/QwQ), sub-agent, or general.
 */
export function classifyChatSubCategory(
  modelId: string,
  modelName = "",
): ChatSubCategory {
  const combined = `${modelId} ${modelName}`.toLowerCase();
  if (
    combined.includes("o1") ||
    combined.includes("o3") ||
    combined.includes("r1") ||
    combined.includes("qwq") ||
    combined.includes("reason") ||
    combined.includes("thinking") ||
    combined.includes("deepseek-reasoner") ||
    combined.includes("deepseek-r1")
  ) {
    return "reasoning";
  }
  if (
    combined.includes("codex 主") ||
    combined.includes("default") ||
    combined.includes("main agent")
  ) {
    return "main_agent";
  }
  if (
    combined.includes("mini") ||
    combined.includes("flash") ||
    combined.includes("haiku") ||
    combined.includes("sub-agent") ||
    combined.includes("subagent") ||
    combined.includes("fast") ||
    combined.includes("nano") ||
    combined.includes("lite")
  ) {
    return "sub_agent";
  }
  return "general_chat";
}

export interface AutoRoutingOptions {
  capability: UserCapability;
  scheduler?: Scheduler;
  registry?: ChannelRegistry;
  healthTracker?: ChannelHealthTracker;
  accountConnected?: boolean;
  acceptsModel?: (connectionId: string, modelId: string) => boolean;
  connections?: ProviderConnection[];
  targetModel?: string;
  now?: () => number;
  fallbackPolicy?: ModelFallbackPolicy;
  routeReason?: ModelRouteReason;
  promptCacheKey?: string;
}

export interface AutoRoutingResolution {
  connectionId?: string;
  model: string;
  channel?: ChannelIndexEntry;
  providerName?: string;
  source: "api" | "codex" | "default";
  requestedModel?: string;
  canonicalModel?: string;
  resolvedProviderModel?: string;
  capabilitySource?: CapabilitySource;
  fallbackUsed?: boolean;
  fallbackPolicyId?: string;
  reason?: "OK" | "NO_CAPABLE_CHANNEL";
  excludedCandidates?: readonly GatewayRouteCandidateExplanation[];
  promptCacheKey?: string;
}

function inferChannelCapabilitySource(
  entry: ChannelIndexEntry,
): CapabilitySource {
  if (entry.capabilitySource) return entry.capabilitySource;
  if (entry.kind === "official_api") return "official_catalog";
  if (entry.kind === "openai_compatible") return "relay_declared";
  return "static_fallback";
}

function pickBestRegistryCandidate(
  pool: readonly ChannelIndexEntry[],
  resolvedTarget: string,
  options: {
    readonly health?: ChannelHealthTracker;
    readonly routeReason?: ModelRouteReason;
    readonly registry: ChannelRegistry;
    readonly excluded: GatewayRouteCandidateExplanation[];
  },
): ChannelIndexEntry | undefined {
  const { health, routeReason, registry, excluded } = options;
  const schedulable = pool.filter((entry) => {
    const provider = entry.provider ?? entry.adapter.provider;
    const logicalKind = resolveLogicalChannelKind({
      kind: entry.kind,
      logicalKind: entry.logicalKind,
      provider,
    });
    const gate = canScheduleLogicalChannel(
      logicalKind,
      "pooled",
      entry.readiness,
    );
    if (!gate.ok) {
      excluded.push({
        channelId: entry.channelId,
        provider,
        logicalKind,
        readinessTier: "disabled",
        eligible: false,
        reason: gate.reason,
        detail: gate.detail,
        capabilitySource: inferChannelCapabilitySource(entry),
      });
      return false;
    }
    return true;
  });
  if (!schedulable.length) return undefined;

  const healthyPool = health
    ? schedulable.filter((c) => health.isAvailable(c.channelId))
    : schedulable;
  const activePool = healthyPool.length > 0 ? healthyPool : schedulable;

  if (routeReason && routeReason !== "default") {
    const reasonMatched = activePool.filter((entry) =>
      entry.supportedRouteReasons?.includes(routeReason),
    );
    if (reasonMatched.length > 0) {
      const sorted = [...reasonMatched].sort((a, b) => {
        const scoreA = health ? health.healthScore(a.channelId) : 100;
        const scoreB = health ? health.healthScore(b.channelId) : 100;
        if (scoreB !== scoreA) return scoreB - scoreA;
        if (b.priority !== a.priority) return b.priority - a.priority;
        return b.weight - a.weight;
      });
      return sorted[0];
    }
  }

  const tiers = registry.tiers(activePool);
  if (tiers.length === 0 || tiers[0]!.length === 0) return undefined;
  const topTier = [...tiers[0]!].sort((a, b) => {
    const scoreA = health ? health.healthScore(a.channelId) : 100;
    const scoreB = health ? health.healthScore(b.channelId) : 100;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.weight - a.weight;
  });
  const best = topTier[0];
  if (best && !(resolvedTarget in best.modelMapping)) {
    return best;
  }
  return best;
}

function gatherRegistryCandidates(params: {
  readonly registry: ChannelRegistry;
  readonly defaultModel: string;
  readonly targetModel?: string;
  readonly operation: string;
  readonly isExplicitModel: boolean;
  readonly fallbackPolicy?: ModelFallbackPolicy;
  readonly excludedCandidates: GatewayRouteCandidateExplanation[];
}): {
  readonly candidates: ChannelIndexEntry[];
  readonly matchedModel: string;
  readonly fallbackUsed: boolean;
} {
  const {
    registry,
    defaultModel,
    targetModel,
    operation,
    isExplicitModel,
    fallbackPolicy,
    excludedCandidates,
  } = params;
  const direct = registry
    .candidates(defaultModel, operation)
    .filter((c) => registryModelEnabled(c, defaultModel));
  if (direct.length > 0) {
    return {
      candidates: direct,
      matchedModel: defaultModel,
      fallbackUsed: false,
    };
  }
  if (!isExplicitModel) {
    return {
      candidates: collectAutoFallbackEntries(registry, operation).flatMap(
        (entry) => {
          const mapping = Object.entries(entry.modelMapping).filter(([id]) =>
            registryModelEnabled(entry, id),
          );
          return mapping.length
            ? [{ ...entry, modelMapping: Object.fromEntries(mapping) }]
            : [];
        },
      ),
      matchedModel: defaultModel,
      fallbackUsed: false,
    };
  }
  collectRegistryMismatches(
    registry,
    targetModel!,
    operation,
    excludedCandidates,
  );
  const fallbackMatch = pickExplicitRegistryFallback(
    registry,
    operation,
    fallbackPolicy,
  );
  if (fallbackMatch) {
    return { ...fallbackMatch, fallbackUsed: true };
  }
  return { candidates: [], matchedModel: defaultModel, fallbackUsed: false };
}

function resolveRegistryAutoChannel(params: {
  readonly capability: UserCapability;
  readonly registry: ChannelRegistry;
  readonly health?: ChannelHealthTracker;
  readonly targetModel?: string;
  readonly fallbackPolicy?: ModelFallbackPolicy;
  readonly routeReason?: ModelRouteReason;
  readonly isExplicitModel: boolean;
  readonly clampedCacheKey?: string;
  readonly excludedCandidates: GatewayRouteCandidateExplanation[];
}): AutoRoutingResolution | undefined {
  const {
    capability,
    registry,
    health,
    targetModel,
    fallbackPolicy,
    routeReason,
    isExplicitModel,
    clampedCacheKey,
    excludedCandidates,
  } = params;
  const operation = capability === "chat" ? "chat" : "generate";
  const defaultModel = isExplicitModel
    ? targetModel!
    : capability === "chat"
      ? "gpt-4o"
      : "dall-e-3";

  const { candidates, matchedModel, fallbackUsed } = gatherRegistryCandidates({
    registry,
    defaultModel,
    targetModel,
    operation,
    isExplicitModel,
    fallbackPolicy,
    excludedCandidates,
  });
  if (candidates.length === 0) return undefined;

  const best = pickBestRegistryCandidate(candidates, matchedModel, {
    health,
    routeReason,
    registry,
    excluded: excludedCandidates,
  });
  if (!best) return undefined;

  const autoFirstKey = Object.keys(best.modelMapping)[0];
  const canonicalAutoModel =
    defaultModel in best.modelMapping
      ? defaultModel
      : (autoFirstKey ?? defaultModel);
  const resolvedModel = isExplicitModel
    ? (best.modelMapping[matchedModel] ?? matchedModel)
    : (best.modelMapping[canonicalAutoModel] ?? autoFirstKey ?? defaultModel);

  return {
    connectionId: best.channelId,
    model: resolvedModel,
    channel: best,
    providerName: best.adapter.provider,
    source: "api",
    requestedModel: targetModel ?? canonicalAutoModel,
    canonicalModel: targetModel ?? canonicalAutoModel,
    resolvedProviderModel: resolvedModel,
    capabilitySource: inferChannelCapabilitySource(best),
    fallbackUsed,
    ...(fallbackUsed && fallbackPolicy
      ? { fallbackPolicyId: fallbackPolicy.id }
      : {}),
    reason: "OK",
    excludedCandidates,
    ...(clampedCacheKey ? { promptCacheKey: clampedCacheKey } : {}),
  };
}

function collectRegistryMismatches(
  registry: ChannelRegistry,
  targetModel: string,
  operation: string,
  excluded: GatewayRouteCandidateExplanation[],
): void {
  const snap = registry.snapshot();
  for (const reg of snap.registrations) {
    if (!reg.enabled) continue;
    if (
      supportsOperation(reg.capabilities, operation) &&
      !(targetModel in reg.modelMapping)
    ) {
      const provider = reg.provider ?? reg.adapter.provider;
      excluded.push({
        channelId: reg.id,
        provider,
        logicalKind: resolveLogicalChannelKind({
          kind: reg.kind,
          logicalKind: reg.logicalKind,
          provider,
        }),
        readinessTier: "ready",
        eligible: false,
        reason: "model_mismatch",
        detail: `Channel ${reg.id} does not serve ${targetModel}`,
        capabilitySource: reg.capabilitySource,
      });
    }
  }
}

function pickExplicitRegistryFallback(
  registry: ChannelRegistry,
  operation: string,
  fallbackPolicy?: ModelFallbackPolicy,
): { candidates: ChannelIndexEntry[]; matchedModel: string } | undefined {
  if (
    !fallbackPolicy?.allowedModels.length ||
    fallbackPolicy.allowModelSubstitution === false
  ) {
    return undefined;
  }
  for (const fallbackModel of fallbackPolicy.allowedModels) {
    const fallbackCands = registry
      .candidates(fallbackModel, operation)
      .filter((c) => registryModelEnabled(c, fallbackModel));
    if (fallbackCands.length > 0) {
      return { candidates: fallbackCands, matchedModel: fallbackModel };
    }
  }
  return undefined;
}

function registryModelEnabled(
  entry: ChannelIndexEntry,
  model: string,
): boolean {
  const { models } = getConnectionPrefs(entry.channelId);
  return (
    models[model]?.enabled !== false &&
    models[entry.modelMapping[model]]?.enabled !== false
  );
}

function collectAutoFallbackEntries(
  registry: ChannelRegistry,
  operation: string,
): ChannelIndexEntry[] {
  const snap = registry.snapshot();
  return snap.registrations
    .filter(
      (r) =>
        r.enabled &&
        supportsOperation(r.capabilities, operation) &&
        snap.states.get(r.id) !== "disabled" &&
        snap.states.get(r.id) !== "quarantined",
    )
    .map((r) => ({
      channelId: r.id,
      adapter: r.adapter,
      kind: r.kind,
      priority: r.priority,
      weight: r.weight,
      baseUrl: r.baseUrl,
      credentialRef: r.credentialRef,
      capabilities: r.capabilities,
      modelMapping: r.modelMapping,
      timeoutMs: r.timeoutMs,
      ...(r.provider === undefined ? {} : { provider: r.provider }),
      ...(r.logicalKind === undefined ? {} : { logicalKind: r.logicalKind }),
      ...(r.capabilitySource === undefined
        ? {}
        : { capabilitySource: r.capabilitySource }),
      ...(r.readiness === undefined ? {} : { readiness: r.readiness }),
      ...(r.supportedRouteReasons === undefined
        ? {}
        : { supportedRouteReasons: r.supportedRouteReasons }),
    }));
}

function resolveConnectionsAutoChannel(params: {
  readonly acceptsModel?: AutoRoutingOptions["acceptsModel"];
  readonly capability: UserCapability;
  readonly connections: readonly ProviderConnection[];
  readonly health?: ChannelHealthTracker;
  readonly targetModel?: string;
  readonly fallbackPolicy?: ModelFallbackPolicy;
  readonly isExplicitModel: boolean;
  readonly clampedCacheKey?: string;
  readonly excludedCandidates: GatewayRouteCandidateExplanation[];
}): AutoRoutingResolution | undefined {
  const {
    capability,
    connections,
    health,
    targetModel,
    fallbackPolicy,
    isExplicitModel,
    clampedCacheKey,
    excludedCandidates,
  } = params;
  const allowedSet = isExplicitModel
    ? new Set<string>([
        targetModel!,
        ...(fallbackPolicy && fallbackPolicy.allowModelSubstitution !== false
          ? fallbackPolicy.allowedModels
          : []),
      ])
    : undefined;

  const kind = capability === "chat" ? "text" : "image";
  const matching = connections.flatMap((conn) => {
    if (
      conn.kind === "user_oauth_local" ||
      !isConnectionReady(conn) ||
      (conn.activeJobs ?? 0) >= conn.concurrencyLimit ||
      (health && !health.isAvailable(conn.id))
    )
      return [];
    const catalog = enabledModelsForConnection(conn).filter(
      (model) =>
        model.kind === kind &&
        (!params.acceptsModel || params.acceptsModel(conn.id, model.id)),
    );
    const model =
      catalog.find((candidate) => candidate.id === targetModel) ??
      catalog.find((candidate) => !allowedSet || allowedSet.has(candidate.id));
    if (model) return [{ ...conn, model: model.id }];
    if (allowedSet)
      excludedCandidates.push({
        channelId: conn.id,
        provider: conn.provider,
        logicalKind:
          conn.kind === "local_comfyui"
            ? "local_service"
            : conn.kind === "managed_api"
              ? "official_api"
              : "relay_api",
        readinessTier: "ready",
        eligible: false,
        reason: "model_mismatch",
        detail: "连接没有启用所需用途的指定模型",
      });
    return [];
  });
  if (matching.length === 0) return undefined;
  matching.sort((a, b) => {
    if (
      isExplicitModel &&
      (a.model === targetModel) !== (b.model === targetModel)
    )
      return a.model === targetModel ? -1 : 1;
    const latA = getProbeMetric(a.id)?.latencyMs ?? 9999;
    const latB = getProbeMetric(b.id)?.latencyMs ?? 9999;
    if (Math.abs(latA - latB) > 50) return latA - latB;
    return (b.priority ?? 0) - (a.priority ?? 0);
  });
  const best = matching[0]!;
  const resolvedModel = best.model;
  const fallbackUsed = Boolean(
    isExplicitModel && best.model && best.model !== targetModel,
  );
  return {
    connectionId: best.id,
    model: resolvedModel,
    providerName: best.displayName,
    source: "api",
    requestedModel: targetModel ?? resolvedModel,
    canonicalModel: targetModel ?? resolvedModel,
    resolvedProviderModel: resolvedModel,
    capabilitySource:
      best.kind === "managed_api" ? "official_catalog" : "relay_declared",
    fallbackUsed,
    ...(fallbackUsed && fallbackPolicy
      ? { fallbackPolicyId: fallbackPolicy.id }
      : {}),
    reason: "OK",
    excludedCandidates,
    ...(clampedCacheKey ? { promptCacheKey: clampedCacheKey } : {}),
  };
}

/**
 * Delegates auto-routing to ai-gateway/scheduler.ts.
 * Enforces strict explicit model identity (no silent cross-model fallback)
 * unless an explicit fallbackPolicy authorizes specific substitutes.
 */
export function resolveAutoRoutingChannel(
  options: AutoRoutingOptions,
): AutoRoutingResolution {
  const {
    capability,
    scheduler,
    registry,
    healthTracker,
    connections,
    targetModel,
    fallbackPolicy,
    routeReason,
    promptCacheKey,
  } = options;
  const health = scheduler?.health() ?? healthTracker;
  const isExplicitModel = Boolean(
    targetModel &&
    targetModel !== AUTO_ROUTING_MODEL &&
    targetModel !== "auto-routing",
  );
  const clampedCacheKey = promptCacheKey
    ? clampPromptCacheKey(promptCacheKey)
    : undefined;
  const excludedCandidates: GatewayRouteCandidateExplanation[] = [];

  if (registry) {
    const regMatch = resolveRegistryAutoChannel({
      capability,
      registry,
      health,
      targetModel,
      fallbackPolicy,
      routeReason,
      isExplicitModel,
      clampedCacheKey,
      excludedCandidates,
    });
    if (regMatch) return regMatch;
  }

  if (connections && connections.length > 0) {
    const connMatch = resolveConnectionsAutoChannel({
      acceptsModel: options.acceptsModel,
      capability,
      connections,
      health,
      targetModel,
      fallbackPolicy,
      isExplicitModel,
      clampedCacheKey,
      excludedCandidates,
    });
    if (connMatch) return connMatch;
  }

  if (isExplicitModel || !options.accountConnected) {
    return {
      source: "default",
      model: isExplicitModel ? targetModel! : "",
      requestedModel: targetModel,
      canonicalModel: targetModel,
      resolvedProviderModel: undefined,
      capabilitySource: "static_fallback",
      fallbackUsed: false,
      reason: "NO_CAPABLE_CHANNEL",
      excludedCandidates,
      ...(clampedCacheKey ? { promptCacheKey: clampedCacheKey } : {}),
    };
  }

  return capability === "image"
    ? {
        source: "codex",
        model: "",
        providerName: "Codex 内置生图",
        reason: "OK",
      }
    : {
        source: "default",
        model: "",
        providerName: "Codex 账号默认",
        reason: "OK",
      };
}

export function resolvePickerAutoSelection(
  capability: UserCapability,
  connections: ProviderConnection[],
  accountConnected: boolean,
  entries = apiMenuEntries(
    connections,
    undefined,
    capability === "chat" ? "text" : "image",
    "",
  ),
): ModelSelection | undefined {
  const available = entries.filter((entry) => !entry.disabled);
  const route = resolveAutoRoutingChannel({
    capability,
    connections,
    accountConnected,
    acceptsModel: (id, model) =>
      available.some(
        (e) => e.selection?.connectionId === id && e.selection.model === model,
      ),
  });
  if (route.reason !== "OK") return;
  if (route.connectionId)
    return available.find(
      (e) =>
        e.selection?.connectionId === route.connectionId &&
        e.selection?.model === route.model,
    )?.selection;
  return {
    source: route.source,
    model: "",
    kind: capability === "chat" ? "text" : "image",
    displayName: route.providerName,
  };
}

export interface AggregateCapabilityOptions {
  capability: UserCapability;
  connections?: ProviderConnection[];
  catalogs?: ModelCatalog[];
  agentModels?: Array<{ id: string; model?: string; displayName?: string }>;
  agentStatus?: string;
  current?: ModelSelection;
  registry?: ChannelRegistry;
  scheduler?: Scheduler;
  includeAutoRouting?: boolean;
  query?: string;
}

/** Helper to collect account/Codex entries for the active capability */
function buildAccountCapabilityEntries(
  capability: UserCapability,
  agentModels: Array<{ id: string; model?: string; displayName?: string }>,
  agentStatus: string,
): Entry[] {
  if (capability === "chat") {
    const list: Entry[] = [
      {
        id: "default:main-agent",
        label: "默认 · Codex 主 Agent",
        detail: "使用账号默认模型，负责规划与调用工具",
        selection: { source: "default", model: "", kind: "text" },
        disabled: agentStatus !== "connected" ? "请先连接 Codex" : undefined,
        terms: ["Codex", "主 Agent", "默认", "default", "规划"],
        metadata: {
          subCategory: "main_agent",
          connectionName: "Codex 账号",
          priority: 150,
        },
      },
    ];

    for (const m of agentModels) {
      const modelId = m.model || m.id;
      const subCat = classifyChatSubCategory(modelId, m.displayName);
      list.push({
        id: `codex:${modelId}`,
        label: m.displayName || modelId,
        detail: "Codex · 已登录账号",
        selection: {
          source: "codex",
          model: modelId,
          kind: "text",
          displayName: m.displayName || modelId,
        },
        disabled: agentStatus !== "connected" ? "请先连接 Codex" : undefined,
        terms: ["Codex", modelId, m.displayName || "", subCat],
        metadata: {
          subCategory: subCat,
          connectionName: "Codex 账号",
          priority: subCat === "reasoning" ? 120 : 100,
        },
      });
    }
    return list;
  }

  return [
    {
      id: "codex:image-generator",
      label: "Codex 内置生图",
      detail: "ChatGPT 账号 · 内置生图",
      selection: {
        source: "codex",
        model: "",
        kind: "image",
        displayName: "Codex 内置生图",
        effectiveModel: "Codex 内置生图",
      },
      disabled: agentStatus !== "connected" ? "请先连接 Codex" : undefined,
      terms: ["Codex", "生图", "ChatGPT", "image"],
      metadata: {
        connectionName: "Codex 账号",
        priority: 100,
      },
    },
  ];
}

function buildConnectionCapabilityEntries(
  capability: UserCapability,
  connections: ProviderConnection[],
  catalogs?: ModelCatalog[],
): Entry[] {
  const list: Entry[] = [];

  for (const connection of connections) {
    if (connection.kind === "user_oauth_local") continue;

    const catalog = enabledModelsForConnection(connection, catalogs);
    for (const model of catalog) {
      if (model.kind !== "text" && model.kind !== "image") continue;
      const modelCap = classifyCapability(model.kind, model.id);
      if (modelCap !== capability) continue;

      let disabledReason: string | undefined;
      if (
        connection.state === "disabled" ||
        connection.state === "quarantined"
      ) {
        disabledReason = "连接已禁用或隔离，请检查设置";
      }

      const probe =
        getProbeMetric(connection.id, model.id) ??
        getProbeMetric(connection.id);
      const subCat =
        capability === "chat"
          ? classifyChatSubCategory(model.id)
          : "image_generation";

      const latencyInfo = probe ? `${probe.latencyMs}ms` : undefined;
      const detailParts = [
        connection.displayName,
        latencyInfo ? `延迟 ${latencyInfo}` : undefined,
        subCat === "reasoning" ? "深度推理" : undefined,
      ].filter(Boolean);

      list.push({
        id: `api:${connection.id}:${model.id}`,
        label: model.id,
        detail: detailParts.join(" · "),
        disabled: disabledReason,
        selection: {
          source: "api",
          model: model.id,
          connectionId: connection.id,
          kind: model.kind,
          displayName: model.id,
        },
        terms: [
          connection.displayName,
          model.id,
          subCat,
          ...modelSearchTerms(model),
        ],
        metadata: {
          connectionId: connection.id,
          connectionName: connection.displayName,
          priority: connection.priority ?? 50,
          weight: 10,
          state:
            connection.state === "disabled"
              ? "disabled"
              : connection.state === "quarantined"
                ? "quarantined"
                : "active",
          latencyMs: probe?.latencyMs,
          subCategory: subCat,
        },
      });
    }
  }

  return list;
}

function sortCapabilityEntries(entries: Entry[]): void {
  const rank = (meta: Record<string, unknown>) => {
    if (meta.subCategory === "main_agent") return 4;
    if (meta.subCategory === "reasoning") return 3;
    if (meta.subCategory === "sub_agent") return 2;
    return 1;
  };

  entries.sort((a, b) => {
    const metaA = (a.metadata ?? {}) as Record<string, unknown>;
    const metaB = (b.metadata ?? {}) as Record<string, unknown>;
    const rankDiff = rank(metaB) - rank(metaA);
    if (rankDiff !== 0) return rankDiff;

    const aDis = Boolean(a.disabled);
    const bDis = Boolean(b.disabled);
    if (aDis !== bDis) return aDis ? 1 : -1;

    return a.label.localeCompare(b.label);
  });
}

/**
 * Aggregates all models across providers by user capability quadrant.
 * Returns entries ready for ModelPickerMenu, beginning with 自动调配 (Auto-Routing).
 */
export function aggregateCapabilityEntries(
  options: AggregateCapabilityOptions,
): Entry[] {
  const {
    capability,
    connections = [],
    catalogs,
    agentModels = [],
    agentStatus = "disconnected",
    current,
    registry,
    scheduler,
    includeAutoRouting = true,
    query = "",
  } = options;

  const rawEntries: Entry[] = [
    ...buildAccountCapabilityEntries(capability, agentModels, agentStatus),
    ...buildConnectionCapabilityEntries(capability, connections, catalogs),
  ];

  // Deduplicate across providers using global deduplication
  const dedupOptions: DeduplicateGlobalOptions = {
    registry,
    scheduler,
    current,
    capability,
  };
  const deduplicated = aggregateGlobalModelCapabilities(
    rawEntries,
    dedupOptions,
  );
  sortCapabilityEntries(deduplicated);

  // 5. Build Auto-Routing entry at index 0
  const result: Entry[] = [];
  if (includeAutoRouting) {
    const autoSelection = createAutoRoutingSelection(capability);
    const isAutoSelected = isAutoRouting(current);
    const autoEntry: Entry = {
      id: modelSelectionId(autoSelection),
      label: AUTO_ROUTING_LABEL,
      detail: AUTO_ROUTING_DETAIL,
      badge: AUTO_ROUTING_BADGE,
      selection: autoSelection,
      checked: isAutoSelected,
      terms: [
        "自动调配",
        "auto",
        "routing",
        "智能调度",
        capability === "chat" ? "对话" : "图像",
      ],
      metadata: {
        isAutoRouting: true,
        capability,
        priority: 9999,
        healthScore: 100,
      },
    };
    result.push(autoEntry);
  }

  // 6. Append deduplicated capability models
  result.push(...deduplicated);

  // 7. Filter with search query if provided
  if (query.trim()) {
    const filtered = searchModels(
      result.map((item) => ({
        ...item,
        terms: [...(item.terms ?? []), item.detail ?? "", item.badge ?? ""],
      })),
      query,
    );
    return filtered.map((f) => f.item);
  }

  return result;
}

export interface ContextWindowResolution {
  readonly contextWindow: number;
  readonly capabilitySource: CapabilitySource;
}

export function resolveEffectiveContextWindow(input: {
  readonly userDeclaredContextWindow?: number;
  readonly officialWindows?: readonly number[];
  readonly relayWindows?: readonly number[];
  readonly allCandidatesOfficial?: boolean;
  readonly staticFallbackWindow?: number;
}): ContextWindowResolution {
  if (
    typeof input.userDeclaredContextWindow === "number" &&
    Number.isFinite(input.userDeclaredContextWindow) &&
    input.userDeclaredContextWindow > 0
  ) {
    return {
      contextWindow: Math.floor(input.userDeclaredContextWindow),
      capabilitySource: "user_declared",
    };
  }

  const validOfficial = (input.officialWindows ?? []).filter(
    (w) => Number.isFinite(w) && w > 0,
  );
  if (input.allCandidatesOfficial !== false && validOfficial.length > 0) {
    return {
      contextWindow: Math.floor(Math.min(...validOfficial)),
      capabilitySource: "official_catalog",
    };
  }

  const validRelay = (input.relayWindows ?? []).filter(
    (w) => Number.isFinite(w) && w > 0,
  );
  if (validRelay.length > 0) {
    return {
      contextWindow: Math.floor(Math.min(...validRelay)),
      capabilitySource: "relay_declared",
    };
  }

  const fallback =
    typeof input.staticFallbackWindow === "number" &&
    Number.isFinite(input.staticFallbackWindow) &&
    input.staticFallbackWindow > 0
      ? Math.floor(input.staticFallbackWindow)
      : 128_000;
  return {
    contextWindow: fallback,
    capabilitySource: "static_fallback",
  };
}

export interface ThinkingVariantResolution {
  readonly baseModel: string;
  readonly thinkingEnabled: boolean;
  readonly reasoningEffort?: "low" | "medium" | "high";
  readonly budgetTokens?: number;
}

export function resolveThinkingVariant(
  modelId: string,
  options?: {
    readonly thinkingBudgetTokens?: number;
    readonly reasoningEffort?: "low" | "medium" | "high";
  },
): ThinkingVariantResolution {
  const trimmed = modelId.trim();
  const hasThinkingSuffix = trimmed.endsWith(":thinking");
  const baseModel = hasThinkingSuffix
    ? trimmed.slice(0, -":thinking".length)
    : trimmed;
  const thinkingEnabled =
    hasThinkingSuffix ||
    (options?.thinkingBudgetTokens !== undefined &&
      options.thinkingBudgetTokens > 0) ||
    options?.reasoningEffort !== undefined;

  return {
    baseModel,
    thinkingEnabled,
    ...(thinkingEnabled
      ? { reasoningEffort: options?.reasoningEffort ?? "high" }
      : {}),
    ...(options?.thinkingBudgetTokens !== undefined
      ? { budgetTokens: options.thinkingBudgetTokens }
      : {}),
  };
}
