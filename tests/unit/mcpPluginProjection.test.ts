import assert from "node:assert/strict";
import test from "node:test";
import * as mcp from "../../src/features/mcp/index.ts";
import * as agent from "../../src/features/agent/index.ts";
import { z } from "zod";
import { PluginHost } from "../../src/features/capabilities/index.ts";
import {
  capabilityManifestSchema,
  kernelPluginManifestSchema,
} from "../../packages/creation-contracts/index.ts";
import {
  createConfigToolHost,
  type ConfigToolPorts,
} from "../../src/features/providers/index.ts";
import { DEFAULT_LOCAL_CONNECTION } from "../../src/domain/providerConnections.ts";
import {
  createAgentApi,
  createAgentHost,
} from "../../src/features/agent/index.ts";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

test("MCP exposes the plugin projection and the shared observable action registry", () => {
  assert.equal(typeof mcp.createMcpPluginProjection, "function");
  assert.equal(typeof agent.UnifiedActionRegistry, "function");
});

const execution = {
  platform: "web" as const,
  permissions: [],
  modelTraits: [],
  resources: [],
  tasks: { submit: async (_id: unknown, task: unknown) => task },
};
function manifest(
  id = "test.plugin",
  name = "test_run",
  event = "template.changed",
) {
  const capability = capabilityManifestSchema.parse({
    id: `${id}.run`,
    title: "Run",
    version: "1.0.0",
    kind: "plugin",
    input: "test.input",
    output: "task.id",
    requires: { permissions: [] },
    adapters: [
      {
        id: `${id}.run/local`,
        kind: "local-algo",
        priority: 0,
        compat: "^1.0.0",
      },
    ],
    task: { progress: false, cancellable: false, resumable: false },
    lineage: { inputRoles: [], relation: "derivedFrom" },
    platforms: ["web"],
    card: "docs/features/feat-012-mcp.md",
    degrade: "Unavailable",
  });
  return kernelPluginManifestSchema.parse({
    id,
    title: id,
    version: "1.0.0",
    kind: "plugin",
    provides: [capability],
    requires: ["storage.own"],
    events: { publishes: [event], subscribes: [] },
    uiSlots: [],
    settingsSchema: {
      type: "object",
      properties: {
        enabled: { type: "boolean" },
        credentialRef: { type: "string" },
      },
      required: ["enabled"],
      additionalProperties: false,
    },
    mcpTools: [
      {
        name,
        description: "Run test action",
        capabilityId: capability.id,
        inputSchema: {
          type: "object",
          properties: { text: { type: "string" } },
          required: ["text"],
          additionalProperties: false,
        },
      },
    ],
    storageNamespace: id,
  });
}
function fixture() {
  const host = new PluginHost({
    ports: { "storage.own": { version: "1.0.0", value: {} } },
    events: { "template.changed": z.string(), "asset.changed": z.string() },
    schemas: new Map([
      ["test.input", z.object({ text: z.string() })],
      ["task.id", z.string()],
    ]),
  });
  const actions = new agent.UnifiedActionRegistry();
  const projection = mcp.createMcpPluginProjection({
    host,
    actions,
    context: () => execution,
    readModuleCard: async () =>
      "# MCP\n## 对外接口\n- publicOnly: shared contract\n## 决策\nprivate implementation\n",
  });
  return { host, actions, projection };
}

test("register/replace/unregister update the graph, tools and shared action handlers immediately", async (t) => {
  const f = fixture();
  t.after(() => f.projection.dispose());
  let notices = 0;
  f.projection.subscribe(() => notices++);
  const first = manifest();
  assert.equal(
    (
      await f.host.registerPlugin(first, () => ({
        capabilities: {
          [first.provides[0].id]: async (input) =>
            `first:${(input as { text: string }).text}`,
        },
      }))
    ).state,
    "ACTIVE",
  );
  assert.ok(
    f.projection.snapshot().tools.some((tool) => tool.name === "test_run"),
  );
  assert.equal(
    await f.projection.invoke("test_run", { text: "once" }),
    "first:once",
  );
  assert.ok(
    f.projection
      .graph()
      .edges.some(
        (edge) =>
          edge.from === `module:${first.id}` &&
          edge.to === "event:template.changed" &&
          edge.kind === "publishes",
      ),
  );
  const described = (await f.projection.invoke("kk_modules_describe", {
    moduleId: "mcp",
  })) as { interfaces: string };
  assert.equal(described.interfaces, "- publicOnly: shared contract");
  await assert.rejects(
    f.projection.invoke("kk_modules_describe", {
      moduleId: "../../.kk-memory",
    }),
    /MCP_ACTION_FAILED/,
  );
  const count = notices;
  const second = {
    ...manifest("test.plugin", "test_run_v2", "asset.changed"),
    version: "2.0.0",
  };
  await f.host.replacePlugin(first.id, second, () => ({
    capabilities: { [first.provides[0].id]: async () => "second" },
  }));
  assert.ok(notices > count);
  assert.ok(
    !f.projection.snapshot().tools.some((tool) => tool.name === "test_run"),
  );
  assert.equal(
    await f.projection.invoke("test_run_v2", { text: "once" }),
    "second",
  );
  assert.ok(
    !f.projection
      .graph()
      .edges.some((edge) => edge.to === "event:template.changed"),
  );
  assert.ok(
    f.projection
      .graph()
      .edges.some((edge) => edge.to === "event:asset.changed"),
  );
  const shared = await f.actions.invokeTool(
    "test_run_v2",
    { text: "button" },
    {
      callId: "button",
      signal: new AbortController().signal,
      workspaceRoot: "",
    },
  );
  assert.equal(shared.data, "second");
  assert.equal(
    f.projection.listModules().find((item) => item.id === first.id)?.version,
    "2.0.0",
  );
  await f.host.unregisterPlugin(first.id);
  assert.ok(
    !f.projection.snapshot().tools.some((tool) => tool.name === "test_run_v2"),
  );
});

test("workflow template actions use the same registry and notify on replacement", async (t) => {
  const { actions, projection } = fixture();
  t.after(() => projection.dispose());
  let notices = 0;
  projection.subscribe(() => notices++);
  const action = {
    name: "workflow_batch",
    description: "Template one",
    riskLevel: "mutating" as const,
    parameters: z.strictObject({ count: z.number().int().min(1) }),
    execute: async ({ count }: { count: number }) => count,
  };
  actions.replaceActions("workflow:templates", [action]);
  assert.equal(await projection.invoke(action.name, { count: 2 }), 2);
  await assert.rejects(
    projection.invoke(action.name, { count: 0 }),
    /MCP_ACTION_FAILED/,
  );
  const count = notices;
  actions.replaceActions("workflow:templates", [
    { ...action, description: "Template two", execute: async () => 3 },
  ]);
  assert.ok(notices > count);
  assert.equal(await projection.invoke(action.name, { count: 2 }), 3);
  assert.equal(
    projection.snapshot().tools.find((tool) => tool.name === action.name)
      ?.description,
    "Template two",
  );
  actions.replaceActions("workflow:templates", []);
  assert.ok(
    !projection.snapshot().tools.some((tool) => tool.name === action.name),
  );
});

test("module, capability, Port and event graph nodes keep distinct identities for the same declared ID", async (t) => {
  const original = manifest();
  const id = original.id;
  const host = new PluginHost({
    ports: { [id]: { version: "1.0.0", value: {} } },
    events: { [id]: z.string() },
    schemas: new Map([
      ["test.input", z.object({ text: z.string() })],
      ["task.id", z.string()],
    ]),
  });
  const declaration = {
    ...original,
    requires: [id],
    events: { publishes: [id], subscribes: [] },
    provides: [
      {
        ...original.provides[0],
        id,
        adapters: [{ ...original.provides[0].adapters[0], id: `${id}/local` }],
      },
    ],
    mcpTools: [{ ...original.mcpTools[0], capabilityId: id }],
  };
  await host.registerPlugin(declaration, () => ({
    capabilities: { [id]: async () => "task" },
  }));
  const projection = mcp.createMcpPluginProjection({
    host,
    actions: new agent.UnifiedActionRegistry(),
    context: () => execution,
  });
  t.after(() => projection.dispose());
  const nodes = projection.graph().nodes.filter((node) => node.sourceId === id);
  assert.deepEqual(
    new Set(nodes.map((node) => node.kind)),
    new Set(["plugin", "capability", "port", "event"]),
  );
  assert.equal(new Set(nodes.map((node) => node.id)).size, 4);
});

test("JSON Schema actions validate before execution and owner replacement is atomic", async () => {
  const actions = new agent.UnifiedActionRegistry();
  let calls = 0;
  const action = {
    name: "workflow_raw",
    description: "raw schema",
    riskLevel: "mutating" as const,
    parameters: {
      type: "object",
      properties: { count: { type: "integer", minimum: 1 } },
      required: ["count"],
      additionalProperties: false,
    },
    execute: async () => {
      calls++;
      return "done";
    },
  };
  actions.replaceActions("first", [action]);
  const result = await actions.invokeTool(
    action.name,
    { count: 0 },
    {
      callId: "invalid",
      signal: new AbortController().signal,
      workspaceRoot: "",
    },
  );
  assert.equal(result.ok, false);
  assert.equal(calls, 0);
  actions.unregisterTool(action.name);
  actions.replaceActions("second", [action]);
  assert.throws(
    () => actions.replaceActions("first", [action]),
    /ACTION_NAME_CONFLICT/,
  );
  assert.equal(actions.listTools().length, 1);
});

test("executor and event crashes withdraw only the failed plugin tools", async (t) => {
  const f = fixture();
  t.after(() => f.projection.dispose());
  const bad = manifest("bad.plugin", "bad_run");
  const good = manifest("good.plugin", "good_run");
  await f.host.registerPlugin(good, () => ({
    capabilities: { [good.provides[0].id]: async () => "good" },
  }));
  await f.host.registerPlugin(bad, () => ({
    capabilities: {
      [bad.provides[0].id]: async () => {
        throw new Error("sk-neverexposethiscredential");
      },
    },
  }));
  await assert.rejects(
    f.projection.invoke("bad_run", { text: "fail" }),
    /^Error: MCP_ACTION_FAILED$/,
  );
  assert.equal(
    f.host.list().find((item) => item.id === bad.id)?.state,
    "DEGRADED",
  );
  assert.ok(
    !f.projection.snapshot().tools.some((tool) => tool.name === "bad_run"),
  );
  assert.equal(
    await f.projection.invoke("good_run", { text: "healthy" }),
    "good",
  );
  await f.host.replacePlugin(
    bad.id,
    { ...bad, events: { publishes: [], subscribes: ["template.changed"] } },
    (context) => {
      context.subscribe("template.changed", () => {
        throw new Error("event crash");
      });
      return { capabilities: { [bad.provides[0].id]: async () => "restored" } };
    },
  );
  await f.host.publish("template.changed", "update");
  assert.ok(
    !f.projection.snapshot().tools.some((tool) => tool.name === "bad_run"),
  );
  assert.equal(
    await f.projection.invoke("good_run", { text: "healthy" }),
    "good",
  );
});

test("plugin settings use the existing propose/apply/rollback host with confirmation and no secrets", async (t) => {
  const f = fixture();
  t.after(() => f.projection.dispose());
  const declared = manifest();
  await f.host.registerPlugin(declared, () => ({
    capabilities: { [declared.provides[0].id]: async () => "task" },
  }));
  const values = new Map<string, string>();
  let allow = false;
  const pluginPort = mcp.createPluginSettingsPort(
    f.projection,
    {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    },
    async () => allow,
  );
  const snapshots = new Map<string, unknown>();
  let connections = [structuredClone(DEFAULT_LOCAL_CONNECTION)];
  let writes = 0;
  const ports: ConfigToolPorts = {
    read: async () => ({ connections, revision: null }),
    write: async (next) => {
      connections = next;
      writes++;
    },
    saveSnapshot: async (snapshot) => {
      snapshots.set(snapshot.id, structuredClone(snapshot));
    },
    loadSnapshot: async (id) => snapshots.get(id),
    capabilities: async () => [],
    requestCredential: async () => ({ status: "cancelled" }),
    testConnection: async () => ({ ok: true, modelCount: 0 }),
    notify: () => undefined,
    plugins: pluginPort,
  };
  const config = createConfigToolHost(ports);
  const draft = {
    plugins: { [declared.id]: { enabled: true, credentialRef: "vault-ref" } },
  };
  const proposed = await config.execute("kk_config_propose", { draft });
  assert.equal(proposed.valid, true);
  assert.equal(values.size, 0);
  await assert.rejects(
    config.execute("kk_config_apply", {
      draft,
      expectedVersion: proposed.version,
    }),
    /CONFIG_CONFIRMATION_REQUIRED/,
  );
  assert.equal(writes, 0);
  allow = true;
  const applied = await config.execute("kk_config_apply", {
    draft,
    expectedVersion: proposed.version,
  });
  assert.equal(applied.status, "applied");
  assert.deepEqual(await pluginPort.read(), draft.plugins);
  const restored = await config.execute("kk_config_rollback", {
    snapshotId: applied.snapshotId,
    expectedVersion: applied.version,
  });
  assert.equal(restored.status, "restored");
  assert.deepEqual(await pluginPort.read(), {});
  assert.equal(
    (
      await config.execute("kk_config_propose", {
        draft: { plugins: { [declared.id]: { enabled: "wrong" } } },
      })
    ).valid,
    false,
  );
  await assert.rejects(
    config.execute("kk_config_propose", {
      draft: { plugins: { [declared.id]: { apiKey: "never-export" } } },
    }),
    /CONFIG_SECRET/,
  );
  await assert.rejects(
    config.execute("kk_config_apply", {
      draft,
      expectedVersion: applied.version,
    }),
    /CONFIG_STALE/,
  );
  const beforeReplacement = await config.execute("kk_config_get", {});
  await f.host.replacePlugin(
    declared.id,
    {
      ...declared,
      settingsSchema: {
        type: "object",
        properties: {
          enabled: { type: "boolean" },
          credentialRef: { type: "string" },
          label: { type: "string" },
        },
        required: ["enabled"],
        additionalProperties: false,
      },
    },
    () => ({
      capabilities: { [declared.provides[0].id]: async () => "new-task" },
    }),
  );
  await assert.rejects(
    config.execute("kk_config_apply", {
      draft,
      expectedVersion: beforeReplacement.version,
    }),
    /CONFIG_STALE/,
  );
});

test(
  "real stdio MCP / HTTP / SSE hot replacement returns through the A1 host and withdraws crashed tools",
  { timeout: 25_000 },
  async (t) => {
    const f = fixture();
    const declared = manifest();
    await f.host.registerPlugin(declared, () => ({
      capabilities: { [declared.provides[0].id]: async () => "first-handler" },
    }));
    const root = fileURLToPath(new URL("../../", import.meta.url));
    const agentDir = path.join(root, "vendor/canvas-agent");
    const require = createRequire(path.join(agentDir, "package.json"));
    const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
    const {
      StdioClientTransport,
    } = require("@modelcontextprotocol/sdk/client/stdio.js");
    const {
      ToolListChangedNotificationSchema,
    } = require("@modelcontextprotocol/sdk/types.js");
    const temp = await mkdtemp(path.join(os.tmpdir(), "kk-plugin-mcp-"));
    const env = {
      ...process.env,
      KK_AGENT_CONFIG_DIR: temp,
      KK_AGENT_DESKTOP: "1",
      PORT: "0",
      CANVAS_AGENT_TOKEN: "plugin-test-connection-token",
    };
    const child = spawn(
      process.execPath,
      [path.join(agentDir, "dist/index.js"), "--debug"],
      {
        cwd: agentDir,
        env,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    const closed = once(child, "close");
    let logs = "";
    child.stdout.on("data", (chunk) => {
      logs += chunk;
    });
    child.stderr.on("data", (chunk) => {
      logs += chunk;
    });
    const client = new Client({ name: "kk-plugin-integration", version: "1" });
    let notices = 0;
    client.setNotificationHandler(ToolListChangedNotificationSchema, () => {
      notices++;
    });
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    let pump: Promise<void> | undefined;
    let pumpFailure: unknown;
    let stopSync: (() => void) | undefined;
    t.after(async () => {
      stopSync?.();
      await reader?.cancel().catch(() => undefined);
      await pump;
      await client.close();
      child.kill();
      await closed;
      for (const file of await readdir(path.join(temp, "logs")).catch(() => []))
        logs += await readFile(path.join(temp, "logs", file), "utf8");
      f.projection.dispose();
      assert.ok(
        path.resolve(temp).startsWith(path.resolve(os.tmpdir()) + path.sep),
      );
      await rm(temp, { recursive: true, force: true });
      assert.equal(pumpFailure, undefined);
      assert.ok(!logs.includes("sk-neverexposethissecret"));
    });
    const deadline = Date.now() + 7000;
    while (
      !logs.match(/Local URL: (http:\/\/127\.0\.0\.1:\d+)/) &&
      Date.now() < deadline
    )
      await delay(20);
    const base = logs.match(/Local URL: (http:\/\/127\.0\.0\.1:\d+)/)?.[1];
    assert.ok(base, "HTTP child must be listening");
    assert.equal((await fetch(`${base}/api/plugin-tools`)).ok, false);
    const scope = {
      projectId: "projection-project",
      chatId: "projection-chat",
      epoch: "projection-epoch",
    };
    const stream = await fetch(
      `${base}/events?clientId=projection-ui&toolProfile=assets&scope=${encodeURIComponent(JSON.stringify(scope))}`,
      { headers: { "x-canvas-agent-token": env.CANVAS_AGENT_TOKEN } },
    );
    assert.equal(stream.status, 200);
    reader = stream.body!.getReader();
    const hello = new TextDecoder().decode((await reader.read()).value);
    const toolToken = JSON.parse(
      hello.split("\ndata: ")[1].split("\n")[0],
    ).toolToken;
    assert.equal(typeof toolToken, "string");
    const api = createAgentApi({
      endpoint: base,
      token: env.CANVAS_AGENT_TOKEN,
      clientId: "projection-ui",
      scope,
    });
    await api.postState(null);
    await api.activate();
    const host = createAgentHost({
      mcpProjection: f.projection,
      getProject: () => undefined,
      commit: () =>
        assert.fail("MCP projection must not mutate a project directly"),
      generate: async () =>
        assert.fail("MCP projection must use the plugin capability handler"),
    });
    let sync: Promise<unknown> = Promise.resolve();
    stopSync = host.subscribeMcpTools!(() => {
      sync = sync.then(() => api.postMcpTools(host.getMcpTools!()));
    });
    await api.postMcpTools(host.getMcpTools!());
    const stale = createAgentApi({
      endpoint: base,
      token: env.CANVAS_AGENT_TOKEN,
      clientId: "projection-ui",
      scope: { ...scope, epoch: "stale-epoch" },
    });
    await assert.rejects(stale.postMcpTools(host.getMcpTools!()));
    pump = (async () => {
      let buffered = "";
      try {
        while (true) {
          const chunk = await reader!.read();
          if (chunk.done) break;
          buffered += new TextDecoder().decode(chunk.value);
          let boundary: number;
          while ((boundary = buffered.indexOf("\n\n")) >= 0) {
            const frame = buffered.slice(0, boundary);
            buffered = buffered.slice(boundary + 2);
            if (!frame.startsWith("event: tool_call\n")) continue;
            const event = JSON.parse(frame.split("\ndata: ")[1]);
            let result: unknown, error: string | undefined;
            try {
              result = await host.executeMcpTool!(event.name, event.input);
            } catch {
              error = "MCP_ACTION_FAILED";
            }
            await api.postToolResult({
              requestId: event.requestId,
              threadId: event.threadId,
              turnId: event.turnId,
              result,
              error,
            });
          }
        }
      } catch (error) {
        pumpFailure = error;
      }
    })();
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [path.join(agentDir, "dist/index.js"), "mcp", "--debug"],
      env: {
        ...env,
        KK_AGENT_TOOL_CLIENT: "projection-ui",
        KK_AGENT_TOOL_SCOPE: JSON.stringify(scope),
        KK_AGENT_TOOL_TOKEN: toolToken,
        KK_AGENT_TOOL_PROFILE: "assets",
      },
      stderr: "pipe",
    });
    transport.stderr?.on("data", (chunk: Buffer) => {
      logs += chunk;
    });
    await client.connect(transport);
    async function waitForTool(name: string, present: boolean) {
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        const listed = await client.listTools();
        if (
          listed.tools.some((tool: { name: string }) => tool.name === name) ===
          present
        )
          return;
        await delay(20);
      }
      assert.fail(`tool availability did not update: ${name}=${present}`);
    }
    await waitForTool("test_run", true);
    const first = await client.callTool({
      name: "test_run",
      arguments: { text: "once" },
    });
    assert.equal(JSON.parse(first.content[0].text), "first-handler");
    const graph = await client.callTool({
      name: "kk_modules_graph",
      arguments: {},
    });
    assert.ok(
      JSON.parse(graph.content[0].text).edges.some(
        (edge: { to: string }) => edge.to === "event:template.changed",
      ),
    );
    const before = notices;
    const replacement = manifest("test.plugin", "test_run_v2", "asset.changed");
    await f.host.replacePlugin(declared.id, replacement, () => ({
      capabilities: {
        [declared.provides[0].id]: async () => {
          throw new Error("sk-neverexposethissecret");
        },
      },
    }));
    await sync;
    await waitForTool("test_run_v2", true);
    await waitForTool("test_run", false);
    assert.ok(notices > before);
    assert.equal(
      (
        await client.callTool({
          name: "test_run_v2",
          arguments: { text: "crash" },
        })
      ).isError,
      true,
    );
    await sync;
    await waitForTool("test_run_v2", false);
    assert.equal(f.host.list()[0].state, "DEGRADED");
    stopSync();
    stopSync = undefined;
    await reader.cancel();
    reader = undefined;
    await pump;
    pump = undefined;
    const offline = await client.callTool({
      name: "kk_modules_describe",
      arguments: { moduleId: "mcp" },
    });
    assert.equal(JSON.parse(offline.content[0].text).module.id, "mcp");
  },
);
