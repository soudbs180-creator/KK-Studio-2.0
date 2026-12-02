// Generated from src/features/mcp/mcpModuleIntrospection.ts; do not edit.
import { z } from "zod";
import { assertConfigPayloadSafe } from "./tools.js";

interface ModuleEntry {
  id: string;
  kind: string;
  status: string;
  paths: string[];
  card: string;
}
interface ModulePlugin {
  id: string;
  state: string;
  manifest?: {
    version: string;
    provides: { id: string; uses?: string[] }[];
    requires: string[];
    events: { publishes: string[]; subscribes: string[] };
  };
}
interface IntrospectionTool {
  name: string;
  description: string;
  parameters: z.ZodType<Record<string, unknown>>;
  execute(input: Record<string, unknown>): unknown | Promise<unknown>;
}

export function coreModuleInterfaces(card?: string): string | null {
  const section = card?.split(
    /^##\s+(?:对外接口|Public interfaces)[^\n]*\n/im,
  )[1];
  return section?.split(/^##\s/m)[0]?.trim() || null;
}

/** Shared by the browser projection and the Node developer introspection fallback. */
export function createModuleIntrospection(
  modules: readonly ModuleEntry[],
  plugins: () => readonly ModulePlugin[],
  readCard: (card: string) => Promise<string | undefined>,
) {
  const listModules = () => {
    const live = new Map(plugins().map((plugin) => [plugin.id, plugin]));
    const registered = modules.map((module) => {
      const plugin = live.get(module.id);
      live.delete(module.id);
      return {
        ...module,
        state: plugin?.state ?? "NOT_LOADED",
        version: plugin?.manifest?.version ?? null,
      };
    });
    return [
      ...registered,
      ...[...live.values()].map((plugin) => ({
        id: plugin.id,
        kind: "plugin",
        state: plugin.state,
        version: plugin.manifest?.version ?? null,
        paths: [],
        card: null,
      })),
    ];
  };
  async function describeModule(moduleId: string) {
    const module = listModules().find((entry) => entry.id === moduleId);
    if (!module) throw new Error("MCP_MODULE_NOT_FOUND");
    const manifest =
      plugins().find((entry) => entry.id === moduleId)?.manifest ?? null;
    const card = module.card ? await readCard(module.card) : undefined;
    const result = {
      module,
      manifest,
      interfaces: coreModuleInterfaces(card),
      cardAvailable: card !== undefined,
    };
    assertConfigPayloadSafe(result);
    return result;
  }
  function graph() {
    const nodes = new Map<
      string,
      { id: string; sourceId: string; kind: string; state?: string }
    >(
      listModules().map((module) => [
        `module:${module.id}`,
        {
          id: `module:${module.id}`,
          sourceId: module.id,
          kind: module.kind,
          state: module.state,
        },
      ]),
    );
    const node = (kind: string, sourceId: string) => {
      const id = `${kind}:${sourceId}`;
      if (!nodes.has(id)) nodes.set(id, { id, sourceId, kind });
      return id;
    };
    const edges: { from: string; to: string; kind: string }[] = [];
    const edge = (
      from: string,
      to: string,
      kind: string,
      targetKind: string,
    ) => {
      edges.push({ from, to: node(targetKind, to), kind });
    };
    for (const { id, manifest } of plugins()) {
      if (!manifest) continue;
      const module = node("module", id);
      for (const capability of manifest.provides) {
        edge(module, capability.id, "provides", "capability");
        for (const used of capability.uses ?? [])
          edge(node("capability", capability.id), used, "uses", "capability");
      }
      for (const port of manifest.requires)
        edge(module, port, "requires", "port");
      for (const event of manifest.events.publishes)
        edge(module, event, "publishes", "event");
      for (const event of manifest.events.subscribes)
        edges.push({
          from: node("event", event),
          to: module,
          kind: "subscribes",
        });
    }
    return { nodes: [...nodes.values()], edges };
  }
  const tools: IntrospectionTool[] = [
    {
      name: "kk_modules_list",
      description:
        "只读列出 config/modules.json 与 PluginHost 的模块/插件定位、状态和版本。",
      parameters: z.strictObject({}),
      execute: listModules,
    },
    {
      name: "kk_modules_describe",
      description:
        "只读返回模块的 PluginManifest 与 MODULE.md 核心公开接口；不读取用户记忆。",
      parameters: z.strictObject({ moduleId: z.string().min(1).max(120) }),
      execute: (input) => describeModule(String(input.moduleId)),
    },
    {
      name: "kk_modules_graph",
      description:
        "只读从 provides / requires / events / uses 派生有向关系图。",
      parameters: z.strictObject({}),
      execute: graph,
    },
  ];
  return {
    listModules,
    describeModule,
    graph,
    tools,
    catalog: () =>
      tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: z.toJSONSchema(tool.parameters, { io: "input" }),
        readOnly: true,
      })),
    async invoke(name: string, input: Record<string, unknown>) {
      const tool = tools.find((entry) => entry.name === name);
      if (!tool) throw new Error("MCP_MODULE_TOOL_UNAVAILABLE");
      const parsed = tool.parameters.safeParse(input);
      if (!parsed.success) throw new Error("MCP_INVALID_INPUT");
      const result = await tool.execute(parsed.data);
      assertConfigPayloadSafe(result);
      return result;
    },
  };
}
