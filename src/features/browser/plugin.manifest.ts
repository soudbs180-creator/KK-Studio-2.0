import { z } from "zod";
import {
  capabilityManifestSchema,
  kernelPluginManifestSchema,
} from "../../../packages/creation-contracts/index.ts";
import type {
  KernelPluginManifest,
  PluginJsonSchema,
} from "../../../packages/creation-contracts/index.ts";
import type {
  CapabilityParser,
  PluginContext,
  PluginFactory,
} from "../capabilities/index.ts";
import type {
  BrowserProviderId,
  BrowserRuntime,
} from "../../domain/browserContracts.ts";
import { createBrowserBackend } from "../../domain/browserSession.ts";
import {
  readBrowserProvider,
  writeBrowserProvider,
} from "./browserPreferences.ts";

/**
 * Kernel identifiers are segmented (the kernel grammar requires a separator).
 * The logical module name "browser" is therefore declared as the namespaced
 * kernel plugin id "kk.browser"; the same value is the storage namespace.
 */
export const BROWSER_PLUGIN_ID = "kk.browser";
export const BROWSER_RUNTIME_PORT = "browser.runtime";
export const BROWSER_PROVIDER_CHANGED_EVENT = "browser.provider-changed";

const providerIdSchema = z.enum(["internal", "edge", "chrome", "ego-lite"]);

// Capability input parsers; the named schema strings and parsers stay together.
export const browserProviderRequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("read") }).strict(),
  z.object({ action: z.literal("write"), provider: providerIdSchema }).strict(),
]);
export type BrowserProviderRequest = z.infer<
  typeof browserProviderRequestSchema
>;

export const browserSessionRequestSchema = z
  .object({ provider: providerIdSchema.optional() })
  .strict();
export type BrowserSessionRequest = z.infer<typeof browserSessionRequestSchema>;

/** Parsers a host must register for the capability input/output names below. */
export const browserCapabilitySchemas: ReadonlyMap<string, CapabilityParser> =
  new Map<string, CapabilityParser>([
    ["browser.provider-request", browserProviderRequestSchema],
    ["browser.provider-id", providerIdSchema],
    ["browser.session-request", browserSessionRequestSchema],
    ["browser.session-state", z.string().min(1)],
  ]);

const providerCapability = capabilityManifestSchema.parse({
  id: "browser.provider",
  version: "1.0.0",
  title: "浏览器后端选择",
  kind: "plugin",
  input: "browser.provider-request",
  output: "browser.provider-id",
  requires: { permissions: [] },
  adapters: [
    {
      id: "browser.provider/local",
      kind: "local-algo",
      priority: 0,
      compat: "^1.0.0",
    },
  ],
  task: { progress: false, cancellable: false, resumable: false },
  lineage: { inputRoles: [], relation: "derivedFrom" },
  platforms: ["desktop", "web"],
  card: "docs/features/feat-009-conversation.md",
  degrade: "浏览器偏好存储不可用时回退到内置浏览器。",
});

const sessionCapability = capabilityManifestSchema.parse({
  id: "browser.session",
  version: "1.0.0",
  title: "浏览器会话状态机",
  kind: "plugin",
  input: "browser.session-request",
  output: "browser.session-state",
  requires: { permissions: [] },
  adapters: [
    {
      id: "browser.session/local",
      kind: "local-algo",
      priority: 0,
      compat: "^1.0.0",
    },
  ],
  task: { progress: false, cancellable: false, resumable: false },
  lineage: { inputRoles: [], relation: "derivedFrom" },
  platforms: ["desktop", "web"],
  card: "docs/features/feat-009-conversation.md",
  degrade: "浏览器运行时缺失时无法创建会话。",
});

export const browserSettingsSchema: PluginJsonSchema = {
  type: "object",
  properties: {
    provider: {
      type: "string",
      enum: ["internal", "edge", "chrome", "ego-lite"],
      default: "internal",
    },
  },
  required: ["provider"],
  additionalProperties: false,
};

const providerToolInputSchema: PluginJsonSchema = {
  type: "object",
  properties: {
    action: { type: "string", enum: ["read", "write"] },
    provider: {
      type: "string",
      enum: ["internal", "edge", "chrome", "ego-lite"],
    },
  },
  required: ["action"],
};

const sessionToolInputSchema: PluginJsonSchema = {
  type: "object",
  properties: {
    provider: {
      type: "string",
      enum: ["internal", "edge", "chrome", "ego-lite"],
    },
  },
};

export type BrowserPluginEvents = {
  [BROWSER_PROVIDER_CHANGED_EVENT]: { provider: BrowserProviderId };
};
export type BrowserPluginPorts = {
  [BROWSER_RUNTIME_PORT]: BrowserRuntime;
};
export type BrowserPluginContext = PluginContext<
  BrowserPluginEvents,
  BrowserPluginPorts
>;

export const browserPluginManifest: KernelPluginManifest =
  kernelPluginManifestSchema.parse({
    id: BROWSER_PLUGIN_ID,
    title: "KK Design 浏览器后端",
    version: "1.0.0",
    kind: "plugin",
    contractRange: "^1.0.0",
    provides: [providerCapability, sessionCapability],
    requires: [BROWSER_RUNTIME_PORT],
    events: {
      publishes: [BROWSER_PROVIDER_CHANGED_EVENT],
      subscribes: [],
    },
    uiSlots: [],
    settingsSchema: browserSettingsSchema,
    mcpTools: [
      {
        name: "kk_browser_select_provider",
        description: "读取或持久化 KK Design 选择的浏览器后端。",
        capabilityId: "browser.provider",
        inputSchema: providerToolInputSchema,
      },
      {
        name: "kk_browser_create_session",
        description: "基于宿主浏览器运行时创建会话状态机并返回初始状态。",
        capabilityId: "browser.session",
        inputSchema: sessionToolInputSchema,
      },
    ],
    storageNamespace: BROWSER_PLUGIN_ID,
  });

export const browserPluginFactory: PluginFactory<
  BrowserPluginEvents,
  BrowserPluginPorts
> = (context) => {
  const runtime = context.getPort(BROWSER_RUNTIME_PORT);
  return {
    capabilities: {
      "browser.provider": async (input) => {
        const request = browserProviderRequestSchema.parse(input);
        if (request.action === "write") {
          writeBrowserProvider(null, request.provider);
          await context.publish(BROWSER_PROVIDER_CHANGED_EVENT, {
            provider: request.provider,
          });
          return request.provider;
        }
        return readBrowserProvider();
      },
      "browser.session": async (input) => {
        const request = browserSessionRequestSchema.parse(input);
        const backend = createBrowserBackend(runtime, {
          provider: request.provider,
        });
        return JSON.stringify(backend.getState());
      },
    },
  };
};

/** Structural host surface; PluginHost<BrowserPluginEvents, BrowserPluginPorts> satisfies it. */
export interface BrowserPluginHost {
  registerPlugin(
    manifest: unknown,
    factory: PluginFactory<BrowserPluginEvents, BrowserPluginPorts>,
  ): Promise<unknown>;
  unregisterPlugin(id: string): Promise<boolean>;
  replacePlugin(
    id: string,
    manifest: unknown,
    factory: PluginFactory<BrowserPluginEvents, BrowserPluginPorts>,
  ): Promise<unknown>;
}

export const browserPlugin = {
  id: BROWSER_PLUGIN_ID,
  manifest: browserPluginManifest,
  factory: browserPluginFactory,
} as const;

export function registerBrowserPlugin(host: BrowserPluginHost) {
  return host.registerPlugin(browserPlugin.manifest, browserPlugin.factory);
}

export function unregisterBrowserPlugin(host: BrowserPluginHost) {
  return host.unregisterPlugin(browserPlugin.id);
}

export function replaceBrowserPlugin(host: BrowserPluginHost) {
  return host.replacePlugin(
    browserPlugin.id,
    browserPlugin.manifest,
    browserPlugin.factory,
  );
}
