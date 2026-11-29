import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import {
  capabilityManifestSchema,
  kernelPluginManifestSchema,
  type KernelPluginManifest,
} from "../../packages/creation-contracts/index.ts";
import {
  PluginHost,
  type CapabilityExecutionContext,
} from "../../src/features/capabilities/index.ts";
import {
  BROWSER_PLUGIN_ID,
  BROWSER_PROVIDER_CHANGED_EVENT,
  browserCapabilitySchemas,
  browserPlugin,
  registerBrowserPlugin,
  replaceBrowserPlugin,
  unregisterBrowserPlugin,
} from "../../src/features/browser/index.ts";
import type {
  BrowserPluginEvents,
  BrowserPluginPorts,
  BrowserProviderId,
  BrowserRuntime,
} from "../../src/features/browser/index.ts";

const fakeRuntime: BrowserRuntime = {
  inspect: async (provider) => ({ provider, available: true, message: "ok" }),
  open: async (provider, url) => ({
    provider,
    url,
    started: true,
    message: "ok",
  }),
};

const execution: CapabilityExecutionContext = {
  platform: "desktop",
  permissions: [],
  modelTraits: [],
  resources: [],
  tasks: { submit: async (_id, task) => task },
};

function createHost(): PluginHost<BrowserPluginEvents, BrowserPluginPorts> {
  const schemas = new Map(browserCapabilitySchemas);
  schemas.set("neighbor.input", z.object({}));
  schemas.set("neighbor.output", z.string().min(1));
  return new PluginHost<BrowserPluginEvents, BrowserPluginPorts>({
    ports: {
      "browser.runtime": { version: "1.6.0", value: fakeRuntime },
    },
    events: {
      [BROWSER_PROVIDER_CHANGED_EVENT]: z
        .object({
          provider: z.enum(["internal", "edge", "chrome", "ego-lite"]),
        })
        .strict(),
    },
    schemas,
    contractVersion: "1.6.0",
  });
}

function neighborManifest(
  id: string,
  patch: Partial<KernelPluginManifest> = {},
): KernelPluginManifest {
  return kernelPluginManifestSchema.parse({
    id,
    title: id,
    version: "1.0.0",
    kind: "plugin",
    provides: [],
    requires: [],
    events: { publishes: [], subscribes: [] },
    uiSlots: [],
    settingsSchema: { type: "object" },
    mcpTools: [],
    storageNamespace: id,
    ...patch,
  });
}

function neighborCapability(id: string) {
  return capabilityManifestSchema.parse({
    id,
    title: id,
    version: "1.0.0",
    kind: "plugin",
    input: "neighbor.input",
    output: "neighbor.output",
    requires: { permissions: [] },
    adapters: [
      {
        id: `${id}/local`,
        kind: "local-algo",
        priority: 0,
        compat: "^1.0.0",
      },
    ],
    task: { progress: false, cancellable: false, resumable: false },
    lineage: { inputRoles: [], relation: "derivedFrom" },
    platforms: ["desktop", "web"],
    card: "docs/features/feat-009-conversation.md",
    degrade: "unavailable",
  });
}

test("browser plugin registers through the lifecycle wrapper and projects the manifest", async () => {
  const host = createHost();
  const status = await registerBrowserPlugin(host);
  assert.equal(status.state, "ACTIVE");
  assert.equal(status.id, BROWSER_PLUGIN_ID);
  assert.equal(host.list().length, 1);
  const manifest = host.list()[0].manifest!;
  assert.deepEqual(
    manifest.provides.map((capability) => capability.id),
    ["browser.provider", "browser.session"],
  );
  assert.deepEqual(manifest.requires, ["browser.runtime"]);
  assert.deepEqual(manifest.events.publishes, [BROWSER_PROVIDER_CHANGED_EVENT]);
  assert.deepEqual(manifest.events.subscribes, []);
  assert.equal(manifest.uiSlots.length, 0);
  assert.equal(manifest.settingsSchema.type, "object");
  assert.equal(manifest.storageNamespace, BROWSER_PLUGIN_ID);
  assert.deepEqual(
    manifest.mcpTools.map((tool) => tool.name),
    ["kk_browser_select_provider", "kk_browser_create_session"],
  );

  const replaced = await replaceBrowserPlugin(host);
  assert.equal(replaced.state, "ACTIVE");
  assert.ok((replaced.revision ?? 0) > (status.revision ?? 0));
  assert.equal(host.list().length, 1);
});

test("provider capability reads/writes preference, emits the event and projects MCP tools", async () => {
  const host = createHost();
  const changed: BrowserProviderId[] = [];
  await host.registerPlugin(
    neighborManifest("browser.event-listener", {
      events: { publishes: [], subscribes: [BROWSER_PROVIDER_CHANGED_EVENT] },
    }),
    (context) => {
      context.subscribe(BROWSER_PROVIDER_CHANGED_EVENT, (payload) => {
        changed.push(payload.provider);
      });
      return {};
    },
  );
  await registerBrowserPlugin(host);

  assert.equal(
    await host.runCapability(
      "browser.provider",
      { action: "write", provider: "edge" },
      execution,
    ),
    "edge",
  );
  assert.deepEqual(changed, ["edge"]);
  assert.equal(
    await host.runCapability("browser.provider", { action: "read" }, execution),
    "edge",
  );
  assert.equal(
    await host.runMcpTool(
      "kk_browser_select_provider",
      { action: "write", provider: "chrome" },
      execution,
    ),
    "chrome",
  );
  assert.deepEqual(changed, ["edge", "chrome"]);
  assert.equal(
    await host.runMcpTool(
      "kk_browser_select_provider",
      { action: "read" },
      execution,
    ),
    "chrome",
  );
  await assert.rejects(
    host.runCapability("browser.provider", { action: "nope" }, execution),
  );
});

test("session capability builds a backend state machine from the runtime port", async () => {
  const host = createHost();
  await registerBrowserPlugin(host);

  const external = JSON.parse(
    await host.runCapability(
      "browser.session",
      { provider: "edge" },
      execution,
    ),
  );
  assert.equal(external.provider, "edge");
  assert.equal(external.phase, "idle");
  assert.equal(external.authorized, false);

  const internal = JSON.parse(
    await host.runMcpTool("kk_browser_create_session", {}, execution),
  );
  assert.equal(internal.provider, "internal");
  assert.equal(internal.phase, "ready");
  assert.equal(internal.authorized, true);
});

test("unregister removes capabilities and degrades MCP dispatch", async () => {
  const host = createHost();
  await registerBrowserPlugin(host);
  assert.equal(await unregisterBrowserPlugin(host), true);
  assert.deepEqual(host.list(), []);
  await assert.rejects(
    host.runMcpTool(
      "kk_browser_select_provider",
      { action: "read" },
      execution,
    ),
    /unavailable/,
  );
  await assert.rejects(
    host.runCapability("browser.provider", { action: "read" }, execution),
  );
  assert.equal(await unregisterBrowserPlugin(host), false);
});

test("factory and executor crashes are isolated without poisoning the host or neighbors", async () => {
  const host = createHost();
  await host.registerPlugin(
    neighborManifest("neighbor.plugin", {
      provides: [neighborCapability("neighbor.ping")],
      mcpTools: [
        {
          name: "neighbor_ping",
          description: "ping",
          capabilityId: "neighbor.ping",
          inputSchema: { type: "object" },
        },
      ],
    }),
    () => ({
      capabilities: { "neighbor.ping": async () => "pong" },
    }),
  );

  const crashed = await host.registerPlugin(
    neighborManifest("crash.init"),
    () => {
      throw new Error("factory boom");
    },
  );
  assert.equal(crashed.state, "DEGRADED");
  assert.equal(crashed.reason, "initialization_failed");

  await registerBrowserPlugin(host);
  assert.equal(
    await host.runCapability("neighbor.ping", {}, execution),
    "pong",
  );

  const failedReplace = await host.replacePlugin(
    BROWSER_PLUGIN_ID,
    browserPlugin.manifest,
    () => {
      throw new Error("replace boom");
    },
  );
  assert.equal(failedReplace.state, "DEGRADED");
  assert.equal(
    host.list().find((item) => item.id === BROWSER_PLUGIN_ID)!.state,
    "ACTIVE",
  );
  assert.equal(
    await host.runCapability("neighbor.ping", {}, execution),
    "pong",
  );

  await host.registerPlugin(
    neighborManifest("crash.exec", {
      provides: [neighborCapability("neighbor.boom")],
    }),
    () => ({
      capabilities: {
        "neighbor.boom": async () => {
          throw new Error("executor boom");
        },
      },
    }),
  );
  await assert.rejects(
    host.runCapability("neighbor.boom", {}, execution),
    /plugin_capability_failed/,
  );
  assert.equal(
    host.list().find((item) => item.id === "crash.exec")!.state,
    "DEGRADED",
  );
  assert.equal(
    host.list().find((item) => item.id === BROWSER_PLUGIN_ID)!.state,
    "ACTIVE",
  );
  assert.equal(
    await host.runCapability("neighbor.ping", {}, execution),
    "pong",
  );
});
