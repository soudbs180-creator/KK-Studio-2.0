import { z } from "zod";
import type {
  KernelPluginManifest,
  PluginJsonSchema,
} from "../../../packages/creation-contracts/index.ts";
import {
  assertConfigPayloadSafe,
  configToolNames,
} from "../../domain/configTools.ts";
import type {
  ToolDefinition,
  ToolExecutionContext,
  ToolResult,
} from "../../domain/agentWorkflow.ts";
import type {
  PluginStatus,
  CapabilityExecutionContext,
} from "../capabilities/index.ts";
import { createModuleIntrospection } from "./mcpModuleIntrospection.ts";
import {
  registeredModules,
  readRegisteredModuleCard,
} from "./mcpModuleCatalog.ts";
import {
  parseProjectedCatalog,
  type ProjectedMcpCatalog,
} from "./mcpProjectionContract.ts";

export interface ProjectionPluginHost {
  list(): PluginStatus[];
  subscribe(listener: () => void): () => void;
  runMcpTool(
    name: string,
    input: unknown,
    context: CapabilityExecutionContext,
  ): Promise<string>;
}
export interface McpPluginProjectionOptions {
  host: ProjectionPluginHost;
  actions: ProjectionActionRegistry;
  context(context: ToolExecutionContext): CapabilityExecutionContext;
  readModuleCard?(card: string): Promise<string | undefined>;
}
export interface ProjectionActionRegistry {
  readonly revision: number;
  listTools(): readonly ToolDefinition[];
  hasTool(name: string): boolean;
  ownsAction(owner: string, name: string): boolean;
  replaceActions(owner: string, tools: readonly ToolDefinition[]): void;
  subscribe(listener: () => void): () => void;
  invokeTool(
    name: string,
    input: Record<string, unknown>,
    context: ToolExecutionContext,
  ): Promise<ToolResult>;
}

function inputSchema(schema: PluginJsonSchema): {
  schema: Record<string, unknown>;
  wrapped: boolean;
} {
  const wrapped = typeof schema !== "object" || schema.type !== "object";
  return {
    schema: wrapped
      ? {
          type: "object",
          properties: { input: schema },
          required: ["input"],
          additionalProperties: false,
        }
      : schema,
    wrapped,
  };
}
export function createMcpPluginProjection(options: McpPluginProjectionOptions) {
  const actions = options.actions;
  const owner = `mcp:${crypto.randomUUID()}`;
  const manifests = () =>
    options.host.list().flatMap((status) => (status.manifest ? [status] : []));
  const active = () =>
    manifests().filter((status) => status.state === "ACTIVE");
  const introspection = createModuleIntrospection(
    registeredModules,
    () => options.host.list(),
    options.readModuleCard ?? readRegisteredModuleCard,
  );
  const { listModules, describeModule, graph } = introspection;
  actions.replaceActions(
    `${owner}:architecture`,
    introspection.tools.map((tool): ToolDefinition => ({
      ...tool,
      riskLevel: "read_only",
      maxOutputBytes: 256_000,
    })),
  );
  let projectionErrors: string[] = [];
  const refresh = () => {
    const tools: ToolDefinition[] = [];
    projectionErrors = [];
    for (const status of active()) {
      try {
        assertConfigPayloadSafe(status.manifest);
        tools.push(
          ...status.manifest!.mcpTools.map((tool): ToolDefinition => {
            if (
              tool.name.startsWith("kk_modules_") ||
              (configToolNames as readonly string[]).includes(tool.name) ||
              (actions.hasTool(tool.name) &&
                !actions.ownsAction(`${owner}:plugins`, tool.name))
            )
              throw new Error("MCP_RESERVED_TOOL");
            const projected = inputSchema(tool.inputSchema);
            const parameters = z.fromJSONSchema(projected.schema) as z.ZodType<
              Record<string, unknown>
            >;
            return {
              name: tool.name,
              description: tool.description,
              parameters,
              riskLevel: "mutating",
              execute: (input, context) =>
                options.host.runMcpTool(
                  tool.name,
                  projected.wrapped ? input.input : input,
                  options.context(context),
                ),
            };
          }),
        );
      } catch {
        projectionErrors.push(status.id);
      }
    }
    actions.replaceActions(`${owner}:plugins`, tools);
  };
  refresh();
  const unsubscribe = options.host.subscribe(refresh);
  function snapshot(): ProjectedMcpCatalog {
    return parseProjectedCatalog({
      revision: actions.revision,
      tools: actions.listTools().map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema:
          tool.parameters instanceof z.ZodType
            ? z.toJSONSchema(tool.parameters, { io: "input" })
            : tool.parameters,
        readOnly: tool.riskLevel === "read_only",
      })),
    });
  }
  function settingsSchemas(): Record<
    string,
    KernelPluginManifest["settingsSchema"]
  > {
    const schemas = Object.fromEntries(
      active()
        .filter(({ id }) => !projectionErrors.includes(id))
        .map(({ id, manifest }) => [id, manifest!.settingsSchema]),
    );
    assertConfigPayloadSafe(schemas);
    return schemas;
  }
  function validateSettings(
    draft: Record<string, unknown>,
  ): Record<string, unknown> {
    assertConfigPayloadSafe(draft);
    const schemas = settingsSchemas();
    const validated: Record<string, unknown> = {};
    for (const [id, value] of Object.entries(draft)) {
      if (!Object.hasOwn(schemas, id))
        throw new Error("CONFIG_PLUGIN_UNAVAILABLE");
      const parsed = z.fromJSONSchema(schemas[id]).safeParse(value);
      if (!parsed.success) throw new Error("CONFIG_PLUGIN_INVALID");
      validated[id] = parsed.data;
    }
    return validated;
  }
  return {
    actions,
    snapshot,
    listModules,
    describeModule,
    graph,
    settingsSchemas,
    validateSettings,
    errors: () => [...projectionErrors],
    subscribe: (listener: () => void) => actions.subscribe(listener),
    async invoke(
      name: string,
      input: Record<string, unknown>,
      signal = new AbortController().signal,
    ) {
      assertConfigPayloadSafe(input);
      const result = await actions.invokeTool(name, input, {
        callId: crypto.randomUUID(),
        signal,
        workspaceRoot: "",
      });
      if (!result.ok) throw new Error("MCP_ACTION_FAILED");
      assertConfigPayloadSafe(result.data);
      return result.data;
    },
    dispose() {
      unsubscribe();
      actions.replaceActions(`${owner}:plugins`, []);
      actions.replaceActions(`${owner}:architecture`, []);
    },
  };
}
export type McpPluginProjection = ReturnType<typeof createMcpPluginProjection>;
