import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  capabilityManifestSchema,
  kernelPluginManifestSchema,
} from "../../packages/creation-contracts/index.ts";
import {
  PluginHost,
  type CapabilityExecutionContext,
  type PluginFactory,
} from "../../src/features/capabilities/index.ts";
import {
  browserPlugin,
  browserCapabilitySchemas,
  BROWSER_PLUGIN_ID,
  BROWSER_RUNTIME_PORT,
  BROWSER_PROVIDER_CHANGED_EVENT,
} from "../../src/features/browser/index.ts";
import { createMcpPluginProjection } from "../../src/features/mcp/index.ts";
import { UnifiedActionRegistry } from "../../src/features/agent/index.ts";

const NEIGHBOR_PLUGIN_ID = "kk.neighbor";
const BROKEN_PLUGIN_ID = "kk.broken";
const BROWSER_COMMAND_EVENT = "browser.command";
const NEIGHBOR_PING_EVENT = "neighbor.ping";

type AppEvents = {
  [BROWSER_PROVIDER_CHANGED_EVENT]: { provider: string };
  [BROWSER_COMMAND_EVENT]: { command: string };
  [NEIGHBOR_PING_EVENT]: string;
};
type AppPorts = {
  [BROWSER_RUNTIME_PORT]: {
    inspect(provider: string): Promise<unknown>;
    open(provider: string, url: string): Promise<unknown>;
  };
};

const execution: CapabilityExecutionContext = {
  platform: "web",
  permissions: [],
  modelTraits: [],
  resources: [],
  tasks: { submit: async (_id, task) => task },
};

function mockRuntime() {
  return {
    inspect: async () => ({
      provider: "internal",
      available: true,
      message: "ok",
    }),
    open: async () => ({
      provider: "internal",
      url: "https://example.com",
      started: true,
      message: "ok",
    }),
  };
}

function buildSchemas(): Map<string, z.ZodType> {
  return new Map<string, z.ZodType>([
    ...browserCapabilitySchemas,
    ["neighbor.request", z.strictObject({ text: z.string() })],
    ["neighbor.result", z.string()],
    ["browser.navigate-request", z.strictObject({ url: z.string() })],
    ["browser.navigate-result", z.string()],
    ["broken.request", z.strictObject({ text: z.string() })],
    ["broken.result", z.string()],
  ]);
}

function createHost(): PluginHost<AppEvents, AppPorts> {
  return new PluginHost<AppEvents, AppPorts>({
    ports: {
      "browser.runtime": { version: "1.0.0", value: mockRuntime() },
    },
    events: {
      "browser.provider-changed": z.object({ provider: z.string() }),
      "browser.command": z.object({ command: z.string() }),
      "neighbor.ping": z.string(),
    },
    schemas: buildSchemas(),
  });
}

function neighborState() {
  return {
    providerChanges: [] as string[],
    errors: 0,
    echoCalls: 0,
    disposed: 0,
  };
}

function neighborManifest() {
  const echoCapability = capabilityManifestSchema.parse({
    id: "neighbor.echo",
    title: "邻居回显能力",
    version: "1.0.0",
    kind: "plugin",
    input: "neighbor.request",
    output: "neighbor.result",
    requires: { permissions: [] },
    adapters: [
      {
        id: "neighbor.echo/local",
        kind: "local-algo",
        priority: 0,
        compat: "^1.0.0",
      },
    ],
    task: { progress: false, cancellable: false, resumable: false },
    lineage: { inputRoles: [], relation: "derivedFrom" },
    platforms: ["web"],
    card: "docs/features/feat-009-conversation.md",
    degrade: "Unavailable",
  });
  return kernelPluginManifestSchema.parse({
    id: NEIGHBOR_PLUGIN_ID,
    title: "邻居插件",
    version: "1.0.0",
    kind: "plugin",
    contractRange: "^1.0.0",
    provides: [echoCapability],
    requires: [],
    events: {
      publishes: [NEIGHBOR_PING_EVENT],
      subscribes: [BROWSER_PROVIDER_CHANGED_EVENT],
    },
    uiSlots: [],
    settingsSchema: { type: "object" },
    mcpTools: [
      {
        name: "kk_neighbor_echo",
        description: "邻居插件回显",
        capabilityId: "neighbor.echo",
        inputSchema: {
          type: "object",
          properties: { text: { type: "string" } },
          required: ["text"],
          additionalProperties: false,
        },
      },
    ],
    storageNamespace: NEIGHBOR_PLUGIN_ID,
  });
}

function neighborFactory(
  state: ReturnType<typeof neighborState>,
): PluginFactory<AppEvents, AppPorts> {
  return (context) => {
    context.subscribe(BROWSER_PROVIDER_CHANGED_EVENT, (payload) => {
      try {
        state.providerChanges.push(payload.provider);
      } catch {
        state.errors += 1;
      }
    });
    return {
      capabilities: {
        "neighbor.echo": async (input) => {
          state.echoCalls += 1;
          return `echo:${(input as { text: string }).text}`;
        },
      },
      dispose: () => {
        state.disposed += 1;
      },
    };
  };
}

async function createFixture() {
  const host = createHost();
  const actions = new UnifiedActionRegistry();
  const projection = createMcpPluginProjection({
    host,
    actions,
    context: () => execution,
  });
  const state = neighborState();
  await host.registerPlugin(
    browserPlugin.manifest,
    browserPlugin.factory as PluginFactory<AppEvents, AppPorts>,
  );
  // Reset the module-level browser preference memory so fixtures never leak
  // selections from earlier tests; the neighbor is not subscribed yet.
  await host.runCapability(
    "browser.provider",
    { action: "write", provider: "internal" },
    execution,
  );
  await host.registerPlugin(neighborManifest(), neighborFactory(state));
  return { host, actions, projection, state };
}

function browserV2Manifest() {
  const navigateCapability = capabilityManifestSchema.parse({
    id: "browser.navigate",
    title: "浏览器 V2 导航",
    version: "1.0.0",
    kind: "plugin",
    input: "browser.navigate-request",
    output: "browser.navigate-result",
    requires: { permissions: [] },
    adapters: [
      {
        id: "browser.navigate/local",
        kind: "local-algo",
        priority: 0,
        compat: "^1.0.0",
      },
    ],
    task: { progress: false, cancellable: false, resumable: false },
    lineage: { inputRoles: [], relation: "derivedFrom" },
    platforms: ["desktop", "web"],
    card: "docs/features/feat-009-conversation.md",
    degrade: "导航能力不可用。",
  });
  return kernelPluginManifestSchema.parse({
    id: BROWSER_PLUGIN_ID,
    title: "浏览器 V2",
    version: "2.0.0",
    kind: "plugin",
    contractRange: "^1.0.0",
    provides: [navigateCapability],
    requires: [BROWSER_RUNTIME_PORT],
    events: {
      publishes: [BROWSER_PROVIDER_CHANGED_EVENT],
      subscribes: [BROWSER_COMMAND_EVENT],
    },
    uiSlots: [],
    settingsSchema: { type: "object" },
    mcpTools: [
      {
        name: "kk_browser_v2_navigate",
        description: "V2 浏览器导航",
        capabilityId: "browser.navigate",
        inputSchema: {
          type: "object",
          properties: { url: { type: "string" } },
          required: ["url"],
          additionalProperties: false,
        },
      },
    ],
    storageNamespace: BROWSER_PLUGIN_ID,
  });
}

function browserV2State() {
  return { commands: [] as string[], navigations: 0, disposed: 0 };
}

function browserV2Factory(
  state: ReturnType<typeof browserV2State>,
): PluginFactory<AppEvents, AppPorts> {
  return (context) => {
    context.getPort(BROWSER_RUNTIME_PORT);
    context.subscribe(BROWSER_COMMAND_EVENT, (payload) => {
      state.commands.push(payload.command);
    });
    return {
      capabilities: {
        "browser.navigate": async (input) => {
          const { url } = input as { url: string };
          state.navigations += 1;
          await context.publish(BROWSER_PROVIDER_CHANGED_EVENT, {
            provider: "internal",
          });
          return `navigated:${url}`;
        },
      },
      dispose: () => {
        state.disposed += 1;
      },
    };
  };
}

function brokenManifest() {
  const capability = capabilityManifestSchema.parse({
    id: "broken.run",
    title: "故障能力",
    version: "1.0.0",
    kind: "plugin",
    input: "broken.request",
    output: "broken.result",
    requires: { permissions: [] },
    adapters: [
      {
        id: "broken.run/local",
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
    id: BROKEN_PLUGIN_ID,
    title: "故障插件",
    version: "1.0.0",
    kind: "plugin",
    contractRange: "^1.0.0",
    provides: [capability],
    requires: [],
    events: { publishes: [], subscribes: [] },
    uiSlots: [],
    settingsSchema: { type: "object" },
    mcpTools: [
      {
        name: "kk_broken_run",
        description: "故障插件运行",
        capabilityId: "broken.run",
        inputSchema: {
          type: "object",
          properties: { text: { type: "string" } },
          required: ["text"],
          additionalProperties: false,
        },
      },
    ],
    storageNamespace: BROKEN_PLUGIN_ID,
  });
}

function failingRuntimeManifest() {
  const capability = capabilityManifestSchema.parse({
    id: "browser.fail",
    title: "运行期故障浏览器能力",
    version: "1.0.0",
    kind: "plugin",
    input: "broken.request",
    output: "broken.result",
    requires: { permissions: [] },
    adapters: [
      {
        id: "browser.fail/local",
        kind: "local-algo",
        priority: 0,
        compat: "^1.0.0",
      },
    ],
    task: { progress: false, cancellable: false, resumable: false },
    lineage: { inputRoles: [], relation: "derivedFrom" },
    platforms: ["desktop", "web"],
    card: "docs/features/feat-009-conversation.md",
    degrade: "Unavailable",
  });
  return kernelPluginManifestSchema.parse({
    id: BROWSER_PLUGIN_ID,
    title: "浏览器故障替换件",
    version: "2.0.0",
    kind: "plugin",
    contractRange: "^1.0.0",
    provides: [capability],
    requires: [BROWSER_RUNTIME_PORT],
    events: { publishes: [], subscribes: [] },
    uiSlots: [],
    settingsSchema: { type: "object" },
    mcpTools: [
      {
        name: "kk_browser_fail_run",
        description: "运行期故障工具",
        capabilityId: "browser.fail",
        inputSchema: {
          type: "object",
          properties: { text: { type: "string" } },
          required: ["text"],
          additionalProperties: false,
        },
      },
    ],
    storageNamespace: BROWSER_PLUGIN_ID,
  });
}

function trackUnhandled() {
  const errors: unknown[] = [];
  const handler = (reason: unknown) => {
    errors.push(reason);
  };
  process.on("unhandledRejection", handler);
  return {
    errors,
    stop: () => process.off("unhandledRejection", handler),
  };
}

test("用例1 整体热替换：replacePlugin 自动切换宿主能力、事件总线、动作注册表与 MCP 投影，邻居零报错", async (t) => {
  const unhandled = trackUnhandled();
  t.after(() => {
    unhandled.stop();
    assert.deepEqual(unhandled.errors, []);
  });
  const f = await createFixture();
  t.after(() => f.projection.dispose());

  const browserBefore = f.host.list().find((s) => s.id === BROWSER_PLUGIN_ID)!;
  assert.equal(browserBefore.state, "ACTIVE");
  assert.equal(
    await f.projection.invoke("kk_browser_select_provider", { action: "read" }),
    "internal",
  );
  assert.equal(
    await f.projection.invoke("kk_browser_select_provider", {
      action: "write",
      provider: "edge",
    }),
    "edge",
  );
  assert.deepEqual(f.state.providerChanges, ["edge"]);
  assert.equal(
    await f.projection.invoke("kk_neighbor_echo", { text: "hi" }),
    "echo:hi",
  );
  const toolsBefore = f.projection.snapshot().tools.map((tool) => tool.name);
  assert.ok(toolsBefore.includes("kk_browser_select_provider"));
  assert.ok(toolsBefore.includes("kk_browser_create_session"));
  const revisionBefore = f.actions.revision;

  const v2State = browserV2State();
  const swapped = await f.host.replacePlugin(
    BROWSER_PLUGIN_ID,
    browserV2Manifest(),
    browserV2Factory(v2State),
  );
  assert.equal(swapped.state, "ACTIVE");
  assert.equal(swapped.manifest!.version, "2.0.0");
  assert.ok(f.actions.revision > revisionBefore);

  const neighbor = f.host.list().find((s) => s.id === NEIGHBOR_PLUGIN_ID)!;
  assert.equal(neighbor.state, "ACTIVE");
  assert.equal(f.state.errors, 0);
  assert.equal(
    await f.projection.invoke("kk_neighbor_echo", { text: "again" }),
    "echo:again",
  );

  const toolsAfter = f.projection.snapshot().tools.map((tool) => tool.name);
  assert.ok(!toolsAfter.includes("kk_browser_select_provider"));
  assert.ok(!toolsAfter.includes("kk_browser_create_session"));
  assert.ok(toolsAfter.includes("kk_browser_v2_navigate"));
  assert.ok(toolsAfter.includes("kk_neighbor_echo"));
  assert.equal(f.actions.hasTool("kk_browser_v2_navigate"), true);
  assert.equal(f.actions.hasTool("kk_browser_select_provider"), false);

  assert.equal(
    await f.projection.invoke("kk_browser_v2_navigate", {
      url: "https://a.example",
    }),
    "navigated:https://a.example",
  );
  await assert.rejects(
    f.projection.invoke("kk_browser_select_provider", { action: "read" }),
    /MCP_ACTION_FAILED/,
  );
  await assert.rejects(
    f.host.runMcpTool("kk_browser_select_provider", {}, execution),
    /mcp_tool_unavailable/,
  );
  const removedCapability = await f.host
    .runCapability("browser.provider", { action: "read" }, execution)
    .catch((error: unknown) => error);
  assert.ok(removedCapability instanceof Error);
  assert.equal(
    (removedCapability as { code?: string }).code,
    "capability_unavailable",
  );

  await f.host.publish(BROWSER_COMMAND_EVENT, { command: "reload" });
  assert.deepEqual(v2State.commands, ["reload"]);
  assert.deepEqual(f.state.providerChanges, ["edge", "internal"]);
  assert.equal(v2State.navigations, 1);
  assert.equal(v2State.disposed, 0);
});

test("用例2A 卸载 kk.browser：能力与 MCP 工具结构化失败降级，邻居插件正常，无未捕获异常", async (t) => {
  const unhandled = trackUnhandled();
  t.after(() => {
    unhandled.stop();
    assert.deepEqual(unhandled.errors, []);
  });
  const f = await createFixture();
  t.after(() => f.projection.dispose());

  assert.equal(await f.host.unregisterPlugin(BROWSER_PLUGIN_ID), true);
  assert.equal(await f.host.unregisterPlugin(BROWSER_PLUGIN_ID), false);
  assert.deepEqual(
    f.host.list().map((s) => s.id),
    [NEIGHBOR_PLUGIN_ID],
  );

  const capabilityError = await f.host
    .runCapability("browser.provider", { action: "read" }, execution)
    .catch((error: unknown) => error);
  assert.ok(capabilityError instanceof Error);
  assert.equal(
    (capabilityError as { code?: string }).code,
    "capability_unavailable",
  );
  await assert.rejects(
    f.host.runMcpTool("kk_browser_select_provider", {}, execution),
    /mcp_tool_unavailable/,
  );

  const names = f.projection.snapshot().tools.map((tool) => tool.name);
  assert.ok(!names.some((name) => name.startsWith("kk_browser_")));
  assert.ok(names.includes("kk_neighbor_echo"));
  await assert.rejects(
    f.projection.invoke("kk_browser_create_session", {}),
    /MCP_ACTION_FAILED/,
  );
  assert.equal(
    await f.projection.invoke("kk_neighbor_echo", { text: "ok" }),
    "echo:ok",
  );
  assert.deepEqual(Object.keys(f.projection.settingsSchemas()), [
    NEIGHBOR_PLUGIN_ID,
  ]);
});

test("用例2B 工厂抛错：新插件 DEGRADED 且 MCP 撤回工具；替换 kk.browser 失败时保留旧实例，邻居不受影响", async (t) => {
  const unhandled = trackUnhandled();
  t.after(() => {
    unhandled.stop();
    assert.deepEqual(unhandled.errors, []);
  });
  const f = await createFixture();
  t.after(() => f.projection.dispose());

  const brokenStatus = await f.host.registerPlugin(brokenManifest(), () => {
    throw new Error("factory boom secret");
  });
  assert.equal(brokenStatus.state, "DEGRADED");
  assert.equal(brokenStatus.reason, "initialization_failed");
  assert.equal(
    f.projection.snapshot().tools.some((tool) => tool.name === "kk_broken_run"),
    false,
  );
  await assert.rejects(
    f.host.runMcpTool("kk_broken_run", {}, execution),
    /mcp_tool_unavailable/,
  );

  const candidate = await f.host.replacePlugin(
    BROWSER_PLUGIN_ID,
    browserV2Manifest(),
    () => {
      throw new Error("v2 factory boom");
    },
  );
  assert.equal(candidate.state, "DEGRADED");
  const browser = f.host.list().find((s) => s.id === BROWSER_PLUGIN_ID)!;
  assert.equal(browser.state, "ACTIVE");
  assert.equal(browser.manifest!.version, "1.0.0");
  assert.equal(
    await f.projection.invoke("kk_browser_select_provider", { action: "read" }),
    "internal",
  );

  assert.equal(
    f.host.list().find((s) => s.id === NEIGHBOR_PLUGIN_ID)!.state,
    "ACTIVE",
  );
  assert.equal(
    await f.projection.invoke("kk_neighbor_echo", { text: "x" }),
    "echo:x",
  );
});

test("用例2C 运行期异常：目标插件 DEGRADED、MCP 自动撤回工具且不泄露内部错误，邻居与未卸载能力正常", async (t) => {
  const unhandled = trackUnhandled();
  t.after(() => {
    unhandled.stop();
    assert.deepEqual(unhandled.errors, []);
  });
  const f = await createFixture();
  t.after(() => f.projection.dispose());

  await f.host.replacePlugin(
    BROWSER_PLUGIN_ID,
    failingRuntimeManifest(),
    (context) => {
      context.getPort(BROWSER_RUNTIME_PORT);
      return {
        capabilities: {
          "browser.fail": async () => {
            throw new Error("runtime secret detail");
          },
        },
      };
    },
  );
  assert.ok(
    f.projection
      .snapshot()
      .tools.some((tool) => tool.name === "kk_browser_fail_run"),
  );

  const runtimeError = await f.projection
    .invoke("kk_browser_fail_run", { text: "go" })
    .catch((error: unknown) => error);
  assert.ok(runtimeError instanceof Error);
  assert.equal(runtimeError.message, "MCP_ACTION_FAILED");
  assert.equal(runtimeError.message.includes("runtime secret detail"), false);

  const browser = f.host.list().find((s) => s.id === BROWSER_PLUGIN_ID)!;
  assert.equal(browser.state, "DEGRADED");
  assert.equal(browser.reason, "capability_failed");
  const names = f.projection.snapshot().tools.map((tool) => tool.name);
  assert.ok(!names.some((name) => name.startsWith("kk_browser_")));

  assert.equal(
    f.host.list().find((s) => s.id === NEIGHBOR_PLUGIN_ID)!.state,
    "ACTIVE",
  );
  assert.equal(
    await f.projection.invoke("kk_neighbor_echo", { text: "live" }),
    "echo:live",
  );
});

interface BoundaryViolation {
  plugin: string;
  file: string;
  specifier: string;
  resolved: string;
}
interface BoundaryScanResult {
  plugins: string[];
  violations: BoundaryViolation[];
}

const SPECIFIER_PATTERNS = [
  /\bfrom\s*["']([^"']+)["']/g,
  /\bimport\s*["']([^"']+)["']/g,
  /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
];

function extractSpecifiers(source: string): string[] {
  const found = new Set<string>();
  for (const pattern of SPECIFIER_PATTERNS)
    for (const match of source.matchAll(pattern)) found.add(match[1]);
  return [...found];
}

function listSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listSourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
  }
  return files;
}

function resolveTarget(file: string, specifier: string): string | undefined {
  if (!specifier.startsWith(".")) return undefined;
  const candidate = path.resolve(path.dirname(file), specifier);
  if (fs.existsSync(candidate)) {
    if (fs.statSync(candidate).isDirectory())
      return path.join(candidate, "index.ts");
    return candidate;
  }
  for (const extension of [".ts", ".tsx", ".mts", ".mjs"])
    if (fs.existsSync(candidate + extension)) return candidate + extension;
  return undefined;
}

function scanPluginBoundaries(featuresRoot: string): BoundaryScanResult {
  const pluginDirs = fs
    .readdirSync(featuresRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(featuresRoot, entry.name))
    .filter((dir) => fs.existsSync(path.join(dir, "plugin.manifest.ts")));
  const violations: BoundaryViolation[] = [];
  for (const pluginDir of pluginDirs) {
    const plugin = path.basename(pluginDir);
    for (const file of listSourceFiles(pluginDir)) {
      for (const specifier of extractSpecifiers(
        fs.readFileSync(file, "utf8"),
      )) {
        const resolved = resolveTarget(file, specifier);
        if (!resolved) continue;
        const relativeToFeatures = path.relative(featuresRoot, resolved);
        // Paths outside the features root (domain, packages, base layers) are
        // always allowed; only feature-to-feature imports need guarding.
        if (relativeToFeatures.startsWith("..")) continue;
        const segments = relativeToFeatures.split(path.sep);
        if (segments.length < 2) continue;
        const targetPlugin = segments[0];
        const publicEntry = segments.length === 2 && segments[1] === "index.ts";
        if (targetPlugin !== plugin && !publicEntry)
          violations.push({ plugin, file, specifier, resolved });
      }
    }
  }
  return {
    plugins: pluginDirs.map((dir) => path.basename(dir)),
    violations,
  };
}

test("用例3 插件边界守卫：所有带 plugin.manifest.ts 的插件零跨切片私有 import", () => {
  const featuresRoot = fileURLToPath(
    new URL("../../src/features", import.meta.url),
  );
  const result = scanPluginBoundaries(featuresRoot);
  assert.ok(result.plugins.includes("browser"));
  assert.ok(result.plugins.length >= 1);
  assert.deepEqual(result.violations, []);
});

test("用例3 自检：守卫识别跨插件私有导入并放行公开入口与底座依赖", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kk-boundary-guard-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (relative: string, content: string) => {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };
  write(
    "src/features/a/plugin.manifest.ts",
    [
      'import { x } from "../b/internal.ts";',
      'import { y } from "../capabilities/index.ts";',
      'import { z } from "../b/index.ts";',
      'import zod from "zod";',
      "",
    ].join("\n"),
  );
  write("src/features/b/internal.ts", "export const x = 1;\n");
  write("src/features/b/index.ts", "export const z = 1;\n");
  write("src/features/capabilities/index.ts", "export const y = 1;\n");
  write("src/features/c/plugin.manifest.ts", 'import q from "node:fs";\n');

  const result = scanPluginBoundaries(path.join(root, "src/features"));
  assert.deepEqual([...result.plugins].sort(), ["a", "c"]);
  assert.equal(result.violations.length, 1);
  assert.deepEqual(result.violations[0], {
    plugin: "a",
    file: path.join(root, "src/features/a/plugin.manifest.ts"),
    specifier: "../b/internal.ts",
    resolved: path.join(root, "src/features/b/internal.ts"),
  });
});
