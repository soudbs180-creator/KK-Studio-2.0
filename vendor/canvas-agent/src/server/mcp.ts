import { McpServer, type RegisteredTool } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { parseChatScope } from "../canvas/chat-scope.js";
import { parseToolProfile, profileAllows, type ToolProfile } from "./toolProfiles.js";
import { bindMcpToolProjection, watchMcpPluginProjection } from "./mcpPluginProjection.js";
import { createModuleIntrospection } from "../config/module-introspection.js";
import type { ProjectedMcpCatalog } from "../config/mcp-projection.js";
import { registeredModules, moduleCards } from "../config/module-catalog.js";

import { runCodeBuddy } from "../agent/codebuddy.js";
import { assertConfigPayloadSafe, isConfigToolName, parseConfigToolInput, safeConfigToolResult } from "../config/tools.js";
import {
  toolDescriptions,
  toolInputSchemas,
  toolNames,
  type ToolName,
} from "../canvas/schemas.js";
import {
  loadConfig,
  type CanvasAgentConfig,
  VERSION,
} from "../config.js";

type CanvasAgentToolResponse = {
  ok?: boolean;
  result?: unknown;
  error?: string;
};

type ToolConnection = { path: string; headers: Record<string, string> };

function toolConnection(): ToolConnection | undefined {
  const internalToken = process.env.KK_AGENT_INTERNAL_TOOL_TOKEN;
  if (internalToken) return {
    path: "/internal/turn-tools",
    headers: { "x-kk-internal-tool-token": internalToken },
  };
  const clientId = process.env.KK_AGENT_TOOL_CLIENT;
  const rawScope = process.env.KK_AGENT_TOOL_SCOPE;
  const token = process.env.KK_AGENT_TOOL_TOKEN;
  if (!clientId || !rawScope || !token) return undefined;
  parseChatScope(JSON.parse(rawScope));
  return {
    path: "/api/tools",
    headers: { "x-canvas-agent-client": clientId, "x-canvas-agent-scope": rawScope, "x-kk-tool-token": token },
  };
}

/** 启动通过标准输入输出通信的 MCP 服务。 */
export function createMcpServer(config: CanvasAgentConfig, profile: ToolProfile = "canvas", connection?: ToolConnection) {
  const server = new McpServer(
    { name: "canvas-agent", version: VERSION },
    { instructions: "Use the listed tools for this session. Read current state before writing and reuse the original idempotency key when retrying. Use built-in imagegen or delegate data only with explicit user authorization.", capabilities: { tools: { listChanged: true } } },
  );
  for (const name of toolNames) {
    if (profileAllows(profile, name)) registerCanvasTool(server, config, name, connection);
  }
  if (!profileAllows(profile, "codebuddy_consult")) return server;
  server.registerTool(
    "codebuddy_consult",
    {
      description:
        "将不超过 3000 字的独立短文案、标签或摘要问题委派给本机已登录 CodeBuddy。只发送此轮 prompt；不要传密钥、完整记忆、整份项目素材或历史对话。Codex 负责判断和最终回复。",
      inputSchema: { prompt: z.string().trim().min(1).max(3000) },
    },
    async ({ prompt }, extra) => {
      try {
        if (connection?.path === "/internal/turn-tools")
          await postCanvasAgentTool(config, "codebuddy_consult", { prompt }, connection);
        const cliPath = loadConfig().codebuddy?.cliPath;
        if (!cliPath)
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: "尚未在 KK 设置中配置 CodeBuddy CLI 路径",
              },
            ],
          };
        const result = await runCodeBuddy({
          cliPath,
          prompt,
          signal: extra.signal,
        });
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result) }],
        };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text:
                error instanceof Error ? error.message : "CodeBuddy 调用失败",
            },
          ],
        };
      }
    },
  );
  return server;
}

type HeadlessMcpHost = {
  getScope(): string;
  getMcpTools(): ProjectedMcpCatalog;
  subscribeMcpTools(listener: () => void): () => void;
  executeMcpTool(name: string, input: Record<string, unknown>, signal?: AbortSignal): Promise<unknown>;
  executeReversePromptFlow(input: unknown, signal?: AbortSignal): Promise<unknown>;
  executeGetResult(input: unknown, signal?: AbortSignal): Promise<unknown>;
};

function assertHeadlessNativePayloadSafe(value: unknown) {
  // The generated project prompt ID can include "sk-" inside its timestamp.
  const json = JSON.stringify(value, (field, value) =>
    ["imageNodeId", "nodeId", "fromNodeId", "toNodeId"].includes(field) &&
    typeof value === "string" &&
    /^project-[a-z0-9]{1,16}-[a-z0-9]{8}-prompt$/.test(value)
      ? "[project prompt ID]"
      : value,
  );
  assertConfigPayloadSafe(JSON.parse(json));
}

/** The embedding host supplies an authenticated transport and a scoped workspace. */
export function createHeadlessMcpServer(host: HeadlessMcpHost, profile: ToolProfile = "canvas") {
  const server = new McpServer(
    { name: "canvas-agent", version: VERSION },
    { capabilities: { tools: { listChanged: true } } },
  );
  const boundScope = host.getScope();
  const session = new AbortController();
  function inScope() {
    if (!session.signal.aborted && host.getScope() !== boundScope)
      session.abort(new Error("MCP_SESSION_SCOPE_CHANGED"));
    return !session.signal.aborted;
  }
  function requestSignal(signal?: AbortSignal) {
    return signal ? AbortSignal.any([signal, session.signal]) : session.signal;
  }
  function assertScope() {
    if (!inScope()) throw new Error("MCP_SESSION_SCOPE_CHANGED");
  }
  const nativeTools: RegisteredTool[] = [];
  const native = {
    canvas_create_reverse_prompt_flow: host.executeReversePromptFlow,
    canvas_get_result: host.executeGetResult,
  } as const;
  for (const name of Object.keys(native) as (keyof typeof native)[]) {
    if (!profileAllows(profile, name)) continue;
    const schema = toolInputSchemas[name];
    nativeTools.push(server.registerTool(name, {
      description: toolDescriptions[name],
      inputSchema: schema.shape,
      annotations: { readOnlyHint: name === "canvas_get_result", destructiveHint: false },
    }, async (raw: unknown, { signal }: { signal: AbortSignal }) => {
      try {
        assertScope();
        const input = schema.parse(raw);
        assertHeadlessNativePayloadSafe(input);
        const result = await native[name](input, requestSignal(signal));
        assertScope();
        assertHeadlessNativePayloadSafe(result);
        return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
      } catch {
        return { isError: true, content: [{ type: "text" as const, text: "MCP_ACTION_FAILED" }] };
      }
    }));
  }
  const projection = bindMcpToolProjection(server, async (name, input, signal) => {
    assertScope();
    const result = await host.executeMcpTool(name, input, requestSignal(signal));
    assertScope();
    return result;
  });
  const update = () => {
    if (!inScope()) {
      for (const tool of nativeTools.splice(0)) tool.remove();
      projection.update({ revision: 0, tools: [] });
      return;
    }
    const catalog = host.getMcpTools();
    projection.update({ ...catalog, tools: catalog.tools.filter(({ name }) => profileAllows(profile, name, true)) });
  };
  update();
  const unsubscribe = host.subscribeMcpTools(update);
  const previousClose = server.server.onclose;
  server.server.onclose = () => {
    session.abort();
    unsubscribe();
    projection.dispose();
    previousClose?.();
  };
  return server;
}

export async function startMcpServer() {
  const config = loadConfig(true);
  const profile = parseToolProfile(process.env.KK_AGENT_TOOL_PROFILE);
  const connection = toolConnection();
  const server = createMcpServer(config, profile, connection);
  watchMcpPluginProjection(server, config,
    (name, input) => postCanvasAgentTool(config, name, input, connection),
    createModuleIntrospection(registeredModules, () => [], async (card) => moduleCards[card]),
    profile, connection?.headers);
  await server.connect(new StdioServerTransport());
}

/** 向 MCP Server 注册单个 Canvas Agent 工具。 */
function registerCanvasTool(
  server: McpServer,
  config: CanvasAgentConfig,
  name: ToolName,
  connection?: ToolConnection,
) {
  const schema = toolInputSchemas[name];
  server.registerTool(
    name,
    { description: name === "canvas_apply_ops"
        ? "Apply a canvas operation batch. Read canvas_get_state for expectedRevision and provide a unique idempotencyKey."
        : toolDescriptions[name], inputSchema: schema.shape,
      ...(isConfigToolName(name)
        ? {annotations:{readOnlyHint:["kk_config_get","kk_config_propose","kk_capability_status","kk_connection_test"].includes(name),destructiveHint:false}}
        : name === "canvas_get_result" || name === "generation_get_status"
          ? {annotations:{readOnlyHint:true,destructiveHint:false}}
          : {}),
    },
    async (input: unknown) => {
      if (isConfigToolName(name)) {
        try {
          const result = safeConfigToolResult(name, await postCanvasAgentTool(config,name,parseConfigToolInput(name,input),connection));
          return {content:[{type:"text" as const,text:JSON.stringify(result)}]};
        } catch {
          return {isError:true,content:[{type:"text" as const,text:"CONFIG_TOOL_FAILED：配置工具未完成；请读取当前配置并检查无密钥回执。"}]};
        }
      }
      const result = await postCanvasAgentTool(
        config,
        name,
        schema.parse(input),
        connection,
      );
      return {
        content: [
          { type: "text" as const, text: JSON.stringify(result, null, 2) },
        ],
      };
    },
  );
}

/** 将 MCP 工具调用转发到本地 Canvas Agent HTTP 服务。 */
async function postCanvasAgentTool(
  config: CanvasAgentConfig,
  name: string,
  input: unknown,
  connection?: ToolConnection,
) {
  if (!connection) throw new Error("MCP_SESSION_REQUIRED");
  const res = await fetch(`${config.url}${connection.path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-canvas-agent-token": config.token,
      ...connection.headers,
    },
    body: JSON.stringify({ name, input }),
  });
  const body = (await res.json()) as CanvasAgentToolResponse;
  if (!body.ok) throw new Error(body.error || "tool call failed");
  return body.result;
}
