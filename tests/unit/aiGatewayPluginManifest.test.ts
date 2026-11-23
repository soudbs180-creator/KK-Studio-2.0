import assert from "node:assert/strict";
import test from "node:test";
import * as gateway from "../../src/features/ai-gateway/index.ts";
import {
  PluginHost,
  type CapabilityExecutionContext,
} from "../../src/features/capabilities/index.ts";
import { createMcpPluginProjection } from "../../src/features/mcp/index.ts";
import { UnifiedActionRegistry } from "../../src/features/agent/index.ts";
import { createTestChannelRegistry } from "../support/gatewayFixture.ts";
import type { ChannelAdapter } from "../../src/features/ai-gateway/channels/adapter.ts";

const execution: CapabilityExecutionContext = {
  platform: "desktop",
  permissions: [],
  modelTraits: [],
  resources: [],
  tasks: { submit: async (_id, task) => task },
};

test("gateway plugin is exported from the public entry", () => {
  assert.equal(typeof gateway.aiGatewayPlugin, "object");
  assert.equal(typeof gateway.GatewayRuntime, "function");
});

function fixture() {
  const submissions: string[] = [];
  const adapter: ChannelAdapter = {
    provider: "plugin-fixture",
    kind: "openai_compatible",
    resolveModel: (_, model) => model,
    submit: async (context, _, request) => {
      assert.ok((await request.resolveSecret()) === "synthetic-never-exported");
      submissions.push(context.channelId);
      return { kind: "text", text: "actual adapter response" };
    },
    poll: async () => ({ status: "pending" }),
    probe: async () => ({ ok: true }),
    normalizeError: () => ({
      errorClass: "UPSTREAM_ERROR",
      httpStatus: 502,
      retryable: false,
    }),
  };
  const scheduler = new gateway.Scheduler(
    createTestChannelRegistry([
      {
        id: "primary",
        adapter,
        kind: "openai_compatible",
        enabled: true,
        priority: 100,
        weight: 1,
        baseUrl: "https://fixture.invalid/v1",
        credentialRef: "conn.primary",
        timeoutMs: 1000,
        capabilities: {
          modalities: ["text"],
          operations: ["chat"],
          async: false,
        },
        modelMapping: { model: "upstream" },
      },
    ]),
    { now: () => 1000 },
  );
  const runtime = new gateway.GatewayRuntime(
    scheduler,
    async () => "synthetic-never-exported",
  );
  const host = new PluginHost<
    gateway.AiGatewayPluginEvents,
    gateway.AiGatewayPluginPorts
  >({
    ports: { "gateway.runtime": { version: "1.0.0", value: runtime } },
    schemas: gateway.aiGatewayCapabilitySchemas,
    events: gateway.aiGatewayEventSchemas,
  });
  return { scheduler, submissions, runtime, host };
}

test("MCP status and routing use the shared runtime, reject secret fields, and survive plugin replacement", async (t) => {
  const f = fixture();
  const actions = new UnifiedActionRegistry();
  const projection = createMcpPluginProjection({
    host: f.host,
    actions,
    context: () => execution,
  });
  t.after(() => projection.dispose());
  const plugin = gateway.aiGatewayPlugin;
  const installed = await f.host.registerPlugin(
    plugin.manifest,
    plugin.factory,
  );
  assert.equal(installed.state, "ACTIVE");
  assert.deepEqual(
    projection
      .snapshot()
      .tools.filter((tool) => tool.name.startsWith("kk_gateway_"))
      .map((tool) => tool.name)
      .sort(),
    ["kk_gateway_health", "kk_gateway_routing"],
  );
  assert.ok(projection.settingsSchemas()["kk.ai-gateway"]);
  assert.throws(() =>
    projection.validateSettings({
      "kk.ai-gateway": { apiKey: "sk-" + "x".repeat(32) },
    }),
  );
  assert.deepEqual(
    projection.validateSettings({
      "kk.ai-gateway": { routeMode: "pooled", maxConcurrency: 2 },
    })["kk.ai-gateway"],
    {
      routeMode: "pooled",
      mode: "smart",
      maskOutbound: true,
      maxConcurrency: 2,
      accountConcurrency: 1,
    },
  );
  await projection.invoke("kk_gateway_routing", {
    action: "write",
    settings: { routeMode: "pooled", maxConcurrency: 2 },
  });
  assert.equal(f.runtime.settings().routeMode, "pooled");
  assert.equal(f.scheduler.quota().limit, 2);
  const before = f.runtime.status();
  const result = await projection.invoke("kk_gateway_health", {});
  assert.equal(typeof result, "string");
  assert.deepEqual(JSON.parse(result as string), before);
  assert.equal((result as string).includes("synthetic-never-exported"), false);
  assert.equal((result as string).includes("https://fixture.invalid"), false);
  assert.deepEqual(
    f.runtime.status(),
    before,
    "health query must not mutate shared state",
  );
  await assert.rejects(
    f.host.runMcpTool(
      "kk_gateway_health",
      { apiKey: "sk-" + "x".repeat(32) },
      execution,
    ),
  );
  await assert.rejects(
    f.host.runMcpTool(
      "kk_gateway_routing",
      { action: "write", settings: { credentialRef: "sk-" + "x".repeat(32) } },
      execution,
    ),
  );
  assert.equal(
    (await f.host.replacePlugin(plugin.id, plugin.manifest, plugin.factory))
      .state,
    "ACTIVE",
  );
  assert.equal(f.runtime.settings().routeMode, "pooled");
  await f.host.unregisterPlugin(plugin.id);
  assert.equal(
    projection
      .snapshot()
      .tools.some((tool) => tool.name === "kk_gateway_health"),
    false,
  );
  assert.equal(f.scheduler.quota().limit, 2);
});

test("cooldown events and plugin subscriptions are removed on replacement and unload", async () => {
  const f = fixture();
  const plugin = gateway.aiGatewayPlugin;
  const changes: number[] = [];
  await f.host.registerPlugin(
    {
      ...plugin.manifest,
      id: "gateway.observer",
      storageNamespace: "gateway.observer",
      provides: [],
      requires: [],
      mcpTools: [],
      events: {
        publishes: [],
        subscribes: [gateway.GATEWAY_COOLDOWN_CHANGED_EVENT],
      },
    },
    (context) => {
      context.subscribe(gateway.GATEWAY_COOLDOWN_CHANGED_EVENT, (event) => {
        changes.push(event.revision);
      });
      return {};
    },
  );
  await f.host.registerPlugin(plugin.manifest, plugin.factory);
  const failure = {
    errorClass: "RATE_LIMITED" as const,
    httpStatus: 429,
    retryable: true,
    cooldownMs: 60_000,
    detail: "synthetic-never-exported",
  };
  f.scheduler.reportAccountFailure("conn.primary", failure);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(changes, [1]);
  const status = await f.host.runMcpTool("kk_gateway_health", {}, execution);
  assert.equal(status.includes(failure.detail), false);
  assert.equal(JSON.parse(status).accounts[0].credentialRef, "conn.primary");
  assert.equal(JSON.parse(status).accounts[0].retryAfterMs, 60_000);
  await f.host.replacePlugin(plugin.id, plugin.manifest, plugin.factory);
  f.scheduler.reportAccountFailure("conn.primary", failure);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(changes, [1, 1]);
  await f.host.unregisterPlugin(plugin.id);
  f.scheduler.reportAccountFailure("conn.primary", failure);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(changes, [1, 1]);
  await f.host.unregisterPlugin("gateway.observer");
});

test("dispatch capability executes the host scheduler while MCP never publishes a generation tool", async () => {
  const f = fixture();
  const plugin = gateway.aiGatewayPlugin;
  await f.host.registerPlugin(plugin.manifest, plugin.factory);
  const output = JSON.parse(
    await f.host.runCapability(
      "gateway.dispatch",
      {
        model: "model",
        operation: "chat",
        prompt: "test",
        idempotencyKey: "plugin-call",
      },
      execution,
    ),
  );
  assert.equal(output.kind, "text");
  assert.deepEqual(f.submissions, ["primary"]);
  assert.equal(
    plugin.manifest.mcpTools.some(
      (tool) => tool.capabilityId === "gateway.dispatch",
    ),
    false,
  );
  await f.host.unregisterPlugin(plugin.id);
});
