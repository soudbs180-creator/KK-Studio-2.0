// Public contract entry for feature: mcp
export { createMcpPluginProjection } from "./mcpPluginProjection.ts";
export type {
  McpPluginProjection,
  McpPluginProjectionOptions,
  ProjectionPluginHost,
  ProjectionActionRegistry,
} from "./mcpPluginProjection.ts";
export { parseProjectedCatalog } from "./mcpProjectionContract.ts";
export type {
  ProjectedMcpTool,
  ProjectedMcpCatalog,
} from "./mcpProjectionContract.ts";
export {
  createPluginSettingsPort,
  MCP_PLUGIN_SETTINGS_KEY,
} from "./mcpPluginSettings.ts";
export {
  MCP_SERVERS_STORAGE_KEY,
  parseMcpEndpoint,
  mcpServerSchema,
  McpHttpClient,
  McpServerRegistry,
  filterMcpToolsForModel,
} from "./mcpClient.ts";
export type {
  McpServerConfig,
  McpTool,
  McpHttpClientOptions,
  McpServerStorage,
  ModelToolFilterContext,
} from "./mcpClient.ts";
export {
  isAllowedStdioCommand,
  mcpStdioServerSchema,
  validateStdioEnv,
  mcpServerConfigV2Schema,
} from "./mcpConfig.ts";
export type { McpStdioServerConfig, McpServerConfigV2 } from "./mcpConfig.ts";
export {
  MCP_OUTBOUND_TRANSPORTS,
  mcpOutboundTransportSchema,
  mcpOutboundEndpointSchema,
  isLoopbackAddress,
  isIpv4Literal,
  isIpv6Literal,
  isPublicUnicastAddress,
  parseSecureOutboundEndpoint,
  resolveSecureOutboundEndpoint,
} from "./mcpOutboundEndpoint.ts";
export type {
  McpOutboundTransport,
  McpDnsResolver,
  McpPinnedAddress,
  McpOutboundEndpointOptions,
} from "./mcpOutboundEndpoint.ts";
export {
  KK_STUDIO_SERVER_KEY,
  INBOUND_MCP_TOKEN_ENV,
  INBOUND_MCP_TARGETS,
  INBOUND_MCP_UNVERIFIED,
  inboundMcpEntrySchema,
  findInboundTarget,
  joinInboundPath,
  renderInboundEntry,
  upsertJsonMember,
  removeJsonMember,
  readJsonMember,
  readTomlMember,
  upsertTomlMember,
  removeTomlMember,
  assertStdioCommandAllowed,
} from "./mcpInboundClientConfig.ts";
export type {
  InboundMcpEntry,
  InboundClientId,
  InboundConfigFormat,
  InboundMcpTarget,
} from "./mcpInboundClientConfig.ts";
export {
  createInboundConfigEngine,
  createFileSnapshotStore,
  createMemorySnapshotStore,
  listInboundTargets,
} from "./mcpInboundConfigWriter.ts";
export type {
  McpInboundConfigPort,
  McpInboundSnapshot,
  McpInboundSnapshotEntry,
  McpInboundSnapshotStore,
  McpInboundConfigEngine,
  InboundRoots,
  InboundApplyRequest,
  InboundApplyResult,
  InboundApplyStatus,
  InboundRestoreResult,
} from "./mcpInboundConfigWriter.ts";
