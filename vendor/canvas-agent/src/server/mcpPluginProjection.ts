import { setTimeout as delay } from "node:timers/promises";
import { McpServer, type RegisteredTool } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { toolNames } from "../canvas/schemas.js";
import { parseProjectedCatalog, type ProjectedMcpCatalog } from "../config/mcp-projection.js";
import { assertConfigPayloadSafe } from "../config/tools.js";
import type { CanvasAgentConfig } from "../config.js";
import { profileAllows, type ToolProfile } from "./toolProfiles.js";
import { logger } from "../utils/logger.js";
import type { createModuleIntrospection } from "../config/module-introspection.js";

function validatedCatalog(value: unknown) {
  const catalog = parseProjectedCatalog(value);
  for (const tool of catalog.tools) {
    if ((toolNames as readonly string[]).includes(tool.name) || tool.name === "codebuddy_consult")
      throw new Error("MCP_RESERVED_TOOL");
    if (tool.inputSchema.type !== "object") throw new Error("MCP_OBJECT_INPUT_REQUIRED");
    z.fromJSONSchema(tool.inputSchema);
  }
  return catalog;
}

/** Per-live-client projections only; declarations are supplied by the action owner. */
export class PluginToolCatalog {
  private readonly catalogs = new Map<string, ProjectedMcpCatalog>();
  private readonly listeners = new Set<() => void>();
  private target = "";
  private revision = 0;

  set(clientId: string, value: unknown): void {
    const catalog = validatedCatalog(value);
    if (JSON.stringify(this.catalogs.get(clientId)) === JSON.stringify(catalog)) return;
    this.catalogs.set(clientId, catalog);
    this.changed();
  }
  remove(clientId: string): void {
    if (this.catalogs.delete(clientId)) this.changed();
  }
  select(clientId: string): void {
    if (this.target === clientId) return;
    this.target = clientId;
    this.changed();
  }
  snapshot(clientId = this.target): ProjectedMcpCatalog {
    return { revision: this.revision, tools: structuredClone(this.catalogs.get(clientId)?.tools ?? []) };
  }
  has(name: unknown, clientId = this.target): name is string {
    return typeof name === "string" && Boolean(this.catalogs.get(clientId)?.tools.some((tool) => tool.name === name));
  }
  parseInput(name: string, input: unknown, clientId = this.target): Record<string, unknown> {
    assertConfigPayloadSafe(input);
    const tool = this.catalogs.get(clientId)?.tools.find((item) => item.name === name);
    if (!tool) throw new Error("MCP_TOOL_UNAVAILABLE");
    const parsed = z.fromJSONSchema(tool.inputSchema).safeParse(input);
    if (!parsed.success) throw new Error("MCP_INVALID_INPUT");
    return parsed.data as Record<string, unknown>;
  }
  waitForChange(revision: number, signal: AbortSignal): Promise<ProjectedMcpCatalog> {
    if (signal.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
    if (revision !== this.revision) return Promise.resolve(this.snapshot());
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer);
        this.listeners.delete(changed);
        signal.removeEventListener("abort", aborted);
      };
      const changed = () => { cleanup(); resolve(this.snapshot()); };
      const aborted = () => { cleanup(); reject(new DOMException("Aborted", "AbortError")); };
      const timer = setTimeout(changed, 25_000);
      this.listeners.add(changed);
      signal.addEventListener("abort", aborted, { once: true });
    });
  }
  private changed(): void {
    this.revision++;
    for (const listener of [...this.listeners]) listener();
  }
}

/** Uses the existing SDK registration/removal API, including list_changed. */
export function bindMcpToolProjection(
  server: McpServer,
  call: (name: string, input: Record<string, unknown>, signal?: AbortSignal) => Promise<unknown>,
) {
  const registered = new Map<string, { signature: string; tool: RegisteredTool }>();
  return {
    update(value: unknown) {
      const catalog = validatedCatalog(value);
      const next = new Set(catalog.tools.map((tool) => tool.name));
      for (const [name, entry] of registered) {
        if (!next.has(name)) { entry.tool.remove(); registered.delete(name); }
      }
      for (const declaration of catalog.tools) {
        const signature = JSON.stringify(declaration);
        const previous = registered.get(declaration.name);
        if (previous?.signature === signature) continue;
        previous?.tool.remove();
        const parameters = z.fromJSONSchema(declaration.inputSchema);
        const tool = server.registerTool(declaration.name, {
          description: declaration.description, inputSchema: parameters,
          annotations: { readOnlyHint: declaration.readOnly, destructiveHint: !declaration.readOnly },
        }, async (input: unknown, { signal }) => {
          try {
            assertConfigPayloadSafe(input);
            const result = await call(declaration.name, input as Record<string, unknown>, signal);
            assertConfigPayloadSafe(result);
            return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
          } catch {
            return { isError: true, content: [{ type: "text" as const, text: "MCP_ACTION_FAILED" }] };
          }
        });
        registered.set(declaration.name, { signature, tool });
      }
      // A same-schema hot replacement still changes the action implementation.
      server.sendToolListChanged();
    },
    dispose() {
      for (const { tool } of registered.values()) tool.remove();
      registered.clear();
    },
  };
}

export function watchMcpPluginProjection(
  server: McpServer,
  config: CanvasAgentConfig,
  call: (name: string, input: Record<string, unknown>) => Promise<unknown>,
  fallback?: ReturnType<typeof createModuleIntrospection>,
  profile?: ToolProfile,
  headers?: Record<string, string>,
): () => void {
  const controller = new AbortController();
  let remoteNames = new Set<string>();
  const localNames = new Set(fallback?.catalog().map((tool) => tool.name));
  const binding = bindMcpToolProjection(server, async (name, input) => {
    if (!remoteNames.has(name) && fallback) return fallback.invoke(name, input);
    try { return await call(name, input); }
    catch (error) {
      // Only read-only module introspection may fall back across a disconnect race.
      if (fallback && localNames.has(name)) return fallback.invoke(name, input);
      throw error;
    }
  });
  const update = (catalog: ProjectedMcpCatalog) => {
    const tools = [...new Map([...(fallback?.catalog() ?? []), ...catalog.tools].map((tool) => [tool.name, tool])).values()];
    binding.update({ revision: catalog.revision, tools: profile ? tools.filter(({ name }) => profileAllows(profile, name, true)) : tools });
    remoteNames = new Set(catalog.tools.map((tool) => tool.name));
  };
  update({ revision: 0, tools: [] });
  const previousClose = server.server.onclose;
  const stop = () => { controller.abort(); binding.dispose(); };
  server.server.onclose = () => { stop(); previousClose?.(); };
  if (profile && !headers) return stop;
  void (async () => {
    let revision = -1;
    let available = true;
    while (!controller.signal.aborted) {
      try {
        const response = await fetch(`${config.url}/api/plugin-tools?revision=${revision}`, {
          headers: { "x-canvas-agent-token": config.token, ...headers },
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
        });
        if (!response.ok) throw new Error("MCP_CATALOG_UNAVAILABLE");
        const catalog = parseProjectedCatalog(await response.json());
        if (catalog.revision !== revision) update(catalog);
        revision = catalog.revision;
        available = true;
        // Scoped catalog snapshots are immediate. The internal watcher long-polls.
        if (headers && !Object.hasOwn(headers, "x-kk-internal-tool-token"))
          await delay(1000, undefined, { signal: controller.signal, ref: false });
      } catch {
        if (controller.signal.aborted) break;
        if (available) {
          update({ revision: 0, tools: [] });
          logger.warn("Plugin MCP catalog unavailable; projected tools withdrawn");
        }
        available = false;
        revision = -1;
        try { await delay(1000, undefined, { signal: controller.signal, ref: false }); }
        catch { break; }
      }
    }
  })().catch(() => logger.error("Plugin MCP catalog synchronization stopped"));
  return stop;
}
