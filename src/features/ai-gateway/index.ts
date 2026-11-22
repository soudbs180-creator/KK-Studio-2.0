// Public contract entry for feature: ai-gateway
export { CircuitBreaker, AccountPool } from "./accountPool.ts";
export type {
  AccountPoolEntry,
  CircuitBreakerState,
  CircuitBreakerOptions,
  AccountPoolOptions,
} from "./accountPool.ts";
export {
  chatRequestSchema,
  toOpenAiError,
  buildPrompt,
  buildInput,
  parseChatRequest,
  newCompletionId,
  runChatCompletion,
  extractNormalized,
  noChannelAvailable,
} from "./chat.ts";
export type { ChatRequest, ChatDeps } from "./chat.ts";
export {
  looksLikeSecret,
  assertCredentialRef,
  MemoryCredentialStore,
  ProtectedCredentialStore,
  LayeredCredentialStore,
} from "./credentials.ts";
export type {
  CredentialStore,
  SecretProtector,
  CiphertextStoragePort,
} from "./credentials.ts";
export {
  assertDpapiScope,
  createDpapiSecretProtector,
  createWindowsDpapiPort,
  windowsDpapiArgs,
  WINDOWS_DPAPI_COMMAND,
  WINDOWS_DPAPI_SCRIPT,
} from "./dpapiProtector.ts";
export type {
  DpapiBlobPort,
  DpapiProcessResult,
  DpapiProcessRunner,
  DpapiScope,
} from "./dpapiProtector.ts";
export {
  errorClassSchema,
  errorClasses,
  normalizedErrorSchema,
  gatewayAuthFailed,
  normalizeHttpFailure,
  normalizeTransportFailure,
} from "./errors.ts";
export type { ErrorClass, NormalizedError } from "./errors.ts";
export { ChannelHealthTracker, channelError, Scheduler } from "./scheduler.ts";
export { GatewayCooldownScheduler } from "./cooldownQueue.ts";
export { resetGatewayAffinity } from "./affinityReset.ts";
export {
  rankAccounts,
  routeIntent,
  orderByRouting,
  isRoutingMode,
} from "../../domain/routingGroups.ts";
export type {
  RoutingMode,
  RoutedAccount,
  RoutingRequest,
} from "../../domain/routingGroups.ts";
export { PrivacyMask } from "../../domain/privacyMask.ts";
export { toWireBody, fromWireEvent } from "../../domain/gatewayTranslate.ts";
export type {
  GatewayProtocol,
  CanonicalRequest,
  CanonicalDelta,
} from "../../domain/gatewayTranslate.ts";
export type {
  DispatchRequest,
  DispatchOutcome,
  SchedulerOptions,
} from "./scheduler.ts";

export { ChannelRegistry } from "./channels/registry.ts";

export { supportsOperation } from "./channels/registry.ts";

export type {
  ChannelIndexEntry,
  ChannelRegistration,
} from "./channels/registry.ts";

export {
  ARK_BASE_URL,
  ArkConfigurationError,
  doubaoAdapter,
  isArkEndpointId,
} from "./channels/doubao.ts";

export {
  bumpGatewayCursor,
  readGatewayPreferences,
  writeGatewayPreferences,
} from "./gatewayPreferences.ts";
export type { GatewayPreferences } from "./gatewayPreferences.ts";
export { gatewaySettingsSchema } from "./gatewayPreferences.ts";
export type {
  GatewayRouteMode,
  GatewayPreferenceStorage,
  GatewaySettings,
} from "./gatewayPreferences.ts";
export { GatewayRuntime } from "./runtime.ts";
export { GatewayLeasePool } from "./leases.ts";
export type { GatewayQuota } from "./leases.ts";
export {
  AI_GATEWAY_PLUGIN_ID,
  GATEWAY_RUNTIME_PORT,
  GATEWAY_COOLDOWN_CHANGED_EVENT,
  aiGatewayCapabilitySchemas,
  aiGatewayEventSchemas,
  aiGatewaySettingsSchema,
  aiGatewayPluginManifest,
  aiGatewayPluginFactory,
  aiGatewayPlugin,
} from "./plugin.manifest.ts";
export type {
  AiGatewayPluginEvents,
  AiGatewayPluginPorts,
} from "./plugin.manifest.ts";
export {
  accountsFromConnections,
  rankedConnectionIds,
  textRoutePlan,
  isEnabledTextRoute,
} from "./liveAccounts.ts";
export type { TextRouteTarget } from "./liveAccounts.ts";
export {
  resolveLogicalChannelKind,
  canScheduleLogicalChannel,
  clampPromptCacheKey,
  toPublicRoutePlan,
  TransportCapabilityTracker,
  StageTrace,
} from "./routePlan.ts";
export type {
  LogicalChannelKind,
  CapabilitySource,
  ModelRouteReason,
  ModelFallbackPolicy,
  CandidateReadinessTier,
  PreviewCandidateState,
  CandidateExclusionReason,
  ChannelRuntimeReadiness,
  GatewayRevisionSnapshot,
  GatewayRouteCandidateExplanation,
  GatewayRoutePlan,
  PublicGatewayRoutePlan,
  TransportFallbackClassification,
  TransportDomainScope,
  StageSpan,
} from "./routePlan.ts";
export {
  buildResponsesTransportPayload,
  extractVerifiedFinalResponseId,
  ForeignReasoningSanitizer,
  ConfigOwnershipLedgerManager,
  GatewayToolSafetyGuard,
  isWithinNormalizedDataRoot,
  runReversibleStop,
} from "./protocolResilience.ts";
export type {
  ResponsesToolCall,
  ResponsesHistoryItem,
  ResponsesAffinityState,
  ResponsesInputWireItem,
  ResponsesTransportPayload,
  SanitisableMessage,
  SignatureCacheScope,
  ManagedFieldOwnership,
  OwnershipLedger,
  ToolCommitIntent,
} from "./protocolResilience.ts";
