import { z } from "zod";
import {
  capabilityManifestSchema,
  kernelPluginManifestSchema,
  type PluginJsonSchema,
} from "../../../packages/creation-contracts/index.ts";
import type { CapabilityParser, PluginFactory } from "../capabilities/index.ts";
import { GatewayRuntime, gatewayRoutingPatchSchema } from "./runtime.ts";

export const AI_GATEWAY_PLUGIN_ID = "kk.ai-gateway";
export const GATEWAY_RUNTIME_PORT = "gateway.runtime";
export const GATEWAY_COOLDOWN_CHANGED_EVENT = "gateway.cooldown-changed";

const healthRequestSchema = z.object({}).strict();
const routingRequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("read") }).strict(),
  z
    .object({ action: z.literal("write"), settings: gatewayRoutingPatchSchema })
    .strict(),
]);
const routingToolInputSchema = z
  .object({
    action: z.enum(["read", "write"]),
    settings: gatewayRoutingPatchSchema.optional(),
  })
  .strict();
const dispatchRequestSchema = z
  .object({
    model: z.string().min(1).max(200),
    operation: z.enum(["chat", "generate"]),
    prompt: z.string().min(1).max(100_000),
    idempotencyKey: z.string().min(1).max(200),
    sessionId: z.string().min(1).max(200).optional(),
    channelId: z.string().min(1).max(120).optional(),
  })
  .strict();

export const aiGatewayCapabilitySchemas: ReadonlyMap<string, CapabilityParser> =
  new Map<string, CapabilityParser>([
    ["gateway.health-request", healthRequestSchema],
    ["gateway.routing-request", routingRequestSchema],
    ["gateway.dispatch-request", dispatchRequestSchema],
    ["gateway.result", z.string().min(1)],
  ]);

export type AiGatewayPluginEvents = {
  "gateway.cooldown-changed": { revision: number };
};
export type AiGatewayPluginPorts = { "gateway.runtime": GatewayRuntime };
export const aiGatewayEventSchemas = {
  [GATEWAY_COOLDOWN_CHANGED_EVENT]: z
    .object({ revision: z.number().int().nonnegative() })
    .strict(),
};

export const aiGatewaySettingsSchema: PluginJsonSchema = {
  type: "object",
  properties: {
    routeMode: {
      type: "string",
      enum: ["direct", "pooled"],
      default: "direct",
    },
    mode: {
      type: "string",
      enum: ["smart", "order", "rotate", "usage", "pace"],
      default: "smart",
    },
    maskOutbound: { type: "boolean", default: true },
    maxConcurrency: { type: "integer", minimum: 1, maximum: 4, default: 4 },
    accountConcurrency: { type: "integer", minimum: 1, maximum: 4, default: 1 },
  },
  additionalProperties: false,
};

const provides = (["dispatch", "health", "routing"] as const).map((name) =>
  capabilityManifestSchema.parse({
    id: `gateway.${name}`,
    version: "1.0.0",
    title: `AI 网关 ${name}`,
    kind: "plugin",
    input: `gateway.${name}-request`,
    output: "gateway.result",
    requires: { permissions: [] },
    adapters: [
      {
        id: `gateway.${name}/local`,
        kind: "local-algo",
        priority: 0,
        compat: "^1.0.0",
      },
    ],
    task: { progress: false, cancellable: false, resumable: false },
    lineage: { inputRoles: [], relation: "derivedFrom" },
    platforms: ["desktop", "web"],
    card: "docs/features/feat-038-ai-model-gateway.md",
    degrade: "共享网关运行时未装配时能力不可用。",
  }),
);

export const aiGatewayPluginManifest = kernelPluginManifestSchema.parse({
  id: AI_GATEWAY_PLUGIN_ID,
  title: "KK Design AI 网关",
  version: "1.0.0",
  kind: "plugin",
  contractRange: "^1.0.0",
  provides,
  requires: [GATEWAY_RUNTIME_PORT],
  events: { publishes: [GATEWAY_COOLDOWN_CHANGED_EVENT], subscribes: [] },
  uiSlots: [],
  settingsSchema: aiGatewaySettingsSchema,
  mcpTools: [
    {
      name: "kk_gateway_health",
      description: "只读查询本地并发配额、脱敏账号健康与冷却；厂商余额未知。",
      capabilityId: "gateway.health",
      inputSchema: z.toJSONSchema(healthRequestSchema),
    },
    {
      name: "kk_gateway_routing",
      description: "读取或切换本地网关路由模式、并发和偏好，不接受凭证。",
      capabilityId: "gateway.routing",
      inputSchema: z.toJSONSchema(routingToolInputSchema),
    },
  ],
  storageNamespace: AI_GATEWAY_PLUGIN_ID,
});

export const aiGatewayPluginFactory: PluginFactory<
  AiGatewayPluginEvents,
  AiGatewayPluginPorts
> = (context) => {
  const runtime = context.getPort(GATEWAY_RUNTIME_PORT);
  let revision = 0;
  const unsubscribe = runtime.scheduler.subscribe(() => {
    void context
      .publish(GATEWAY_COOLDOWN_CHANGED_EVENT, { revision: ++revision })
      .catch(unsubscribe);
  });
  context.onCleanup(unsubscribe);
  return {
    capabilities: {
      "gateway.health": async (input) => {
        healthRequestSchema.parse(input);
        return JSON.stringify(runtime.status());
      },
      "gateway.routing": async (input) => {
        const request = routingRequestSchema.parse(input);
        return JSON.stringify(
          request.action === "write"
            ? runtime.configure(request.settings)
            : runtime.settings(),
        );
      },
      "gateway.dispatch": async (input) => {
        const { prompt, ...request } = dispatchRequestSchema.parse(input);
        const outcome = await runtime.dispatch({
          ...request,
          input: {
            model: request.model,
            operation: request.operation,
            prompt,
            attachments: [],
          },
        });
        return JSON.stringify(outcome);
      },
    },
  };
};

export const aiGatewayPlugin = {
  id: AI_GATEWAY_PLUGIN_ID,
  manifest: aiGatewayPluginManifest,
  factory: aiGatewayPluginFactory,
} as const;
