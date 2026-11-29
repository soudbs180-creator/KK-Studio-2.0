import type {
  AgentApprovalDecision,
  AgentConfigResponse,
  AgentConversationState,
  AgentModel,
  AgentPermissionMode,
  AgentThreadResponse,
  CanvasAgentSnapshot,
  AgentTurnInput,
  AgentTurnResponse,
  AgentExecutionScope,
} from "./agentTypes.ts";
import type { ProjectedMcpCatalog } from "../mcp/index.ts";

export class AgentApiError<T = unknown> extends Error {
  readonly status: number;
  readonly response: T & { code?: string; error?: string; msg?: string };
  constructor(
    status: number,
    response: T & { code?: string; error?: string; msg?: string },
  ) {
    super(response.error || response.msg || `Agent 请求失败（HTTP ${status}）`);
    this.name = "AgentApiError";
    this.status = status;
    this.response = response;
  }
}

export class AgentHistoryError extends Error {
  readonly conversation?: AgentConversationState;
  constructor(conversation?: AgentConversationState) {
    super("Agent 历史消息格式无效，未载入该历史，请检查本地服务后重试。");
    this.name = "AgentHistoryError";
    this.conversation = conversation;
  }
}

export type AgentApiClientOptions = {
  endpoint: string;
  token: string;
  clientId: string;
  clientBinding?: string;
  fetcher?: typeof fetch;
  signal?: AbortSignal;
  scope?: AgentExecutionScope;
};

export function agentEndpoint(value: string): string {
  if (value === "/kk-agent") return value;
  const url = new URL(value);
  if (
    url.protocol !== "http:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  )
    throw new Error("Agent 地址必须是本机 HTTP 地址，且不含凭据或路径。");
  return url.origin;
}

export function createAgentApi(options: AgentApiClientOptions) {
  const fetchImpl = options.fetcher ?? fetch;
  const endpoint = agentEndpoint(options.endpoint.trim());
  const scopeHeaders = {
    "x-canvas-agent-token": options.token.trim(),
    "x-canvas-agent-client": options.clientId,
    ...(options.clientBinding
      ? { "x-kk-client-binding": options.clientBinding }
      : {}),
    ...(options.scope
      ? { "x-canvas-agent-scope": JSON.stringify(options.scope) }
      : {}),
  };
  async function request<T>(
    path: string,
    body?: unknown,
    authenticated = true,
  ): Promise<T> {
    const response = await fetchImpl(endpoint + path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...(authenticated ? scopeHeaders : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined
        ? {}
        : {
            body: JSON.stringify(
              options.scope && body && typeof body === "object"
                ? { ...body, scope: options.scope }
                : body,
            ),
          }),
      signal: options.signal
        ? AbortSignal.any([options.signal, AbortSignal.timeout(60000)])
        : AbortSignal.timeout(60000),
      cache: "no-store",
    });
    const data = (await response.json().catch(() => ({}))) as T & {
      ok?: boolean;
      code?: string;
      error?: string;
      msg?: string;
    };
    if (!response.ok || data.ok === false)
      throw new AgentApiError(response.status, data);
    return data;
  }
  async function requestThread(path: string, body?: unknown) {
    const history = await request<AgentThreadResponse>(path, body);
    if (
      history.messages !== undefined &&
      (!Array.isArray(history.messages) ||
        history.messages.some(
          (item) =>
            !item ||
            typeof item.text !== "string" ||
            typeof item.id !== "string" ||
            !item.id ||
            !["user", "assistant", "system", "tool", "error"].includes(
              item.role,
            ),
        ))
    )
      throw new AgentHistoryError(history.conversation);
    return history;
  }
  const clientQuery = `?clientId=${encodeURIComponent(options.clientId)}`;
  return {
    pairInboundMcp: (enabled: boolean) =>
      request<{
        pairing: { token: string; expiresAt: number } | null;
        url: string;
      }>("/canvas/mcp-pairing" + clientQuery, { enabled }),
    postMcpTools: (catalog: ProjectedMcpCatalog) =>
      request("/api/plugin-tools" + clientQuery, catalog),
    health: () =>
      request<{ ok?: boolean; protocolVersion?: number }>(
        "/health",
        undefined,
        false,
      ),
    discover: () => request<AgentConfigResponse>("/config", undefined, false),
    codebuddyConfig: () =>
      request<{ ok: true; configured: boolean; cliPath: string }>(
        "/agent/codebuddy/config",
      ),
    saveCodebuddyConfig: (cliPath: string) =>
      request<{ ok: true; configured: boolean; cliPath: string }>(
        "/agent/codebuddy/config",
        { cliPath },
      ),
    probeCodebuddy: () =>
      request<{ ok: true; model?: string; durationMs: number }>(
        "/agent/codebuddy/probe",
        {},
      ),
    async postState(snapshot: CanvasAgentSnapshot | null): Promise<boolean> {
      await request(
        "/canvas/state" + clientQuery,
        snapshot
          ? {
              ...snapshot,
              // Upstream protocol uses d3's k; KK's internal transform uses scale.
              viewport: {
                x: snapshot.viewport.x,
                y: snapshot.viewport.y,
                k: snapshot.viewport.scale,
              },
              hasCanvas: true,
            }
          : {
              hasCanvas: false,
              ...(options.scope ? { projectId: options.scope.projectId } : {}),
            },
      );
      return true;
    },
    async activate(): Promise<void> {
      await request("/canvas/activate" + clientQuery, {});
    },
    async postToolResult(body: {
      requestId: string;
      threadId?: string;
      turnId?: string;
      result?: unknown;
      error?: string;
    }): Promise<void> {
      await request("/canvas/result" + clientQuery, body);
    },
    postTurn: (input: AgentTurnInput) =>
      request<AgentTurnResponse>("/agent/codex/turn", input),
    async resolveApproval(
      requestId: string,
      decision: AgentApprovalDecision,
    ): Promise<void> {
      await request("/agent/codex/approval", { requestId, decision });
    },
    async interrupt(threadId?: string): Promise<void> {
      await request("/agent/codex/interrupt", { threadId });
    },
    async acknowledgeHistory(
      threadId: string,
      turnIds: string[],
    ): Promise<void> {
      await request("/agent/codex/history/ack", { threadId, turnIds });
    },
    newThread: (permissionMode: AgentPermissionMode) =>
      requestThread("/agent/codex/threads/new", {
        clientId: options.clientId,
        permissionMode,
      }),
    async prepareConversation(
      permissionMode: AgentPermissionMode,
      conversation: AgentConversationState,
      failedPreparationClientId?: string,
    ) {
      try {
        return await requestThread("/agent/codex/conversation/prepare", {
          clientId: options.clientId,
          permissionMode,
          expectedConversationId: conversation.conversationId,
          expectedRevision: conversation.revision,
          ...(failedPreparationClientId ? { failedPreparationClientId } : {}),
        });
      } catch (error) {
        if (error instanceof AgentApiError && error.status === 404)
          throw new Error(
            "当前 Agent 服务不支持安全准备会话，请更新并重新启动本地服务（npm run agent）。",
            { cause: error },
          );
        throw error;
      }
    },
    resumeThread: (threadId: string, permissionMode: AgentPermissionMode) =>
      requestThread(
        `/agent/codex/threads/${encodeURIComponent(threadId)}/resume`,
        { clientId: options.clientId, permissionMode },
      ),
    readThread: (threadId: string) =>
      requestThread(`/agent/codex/threads/${encodeURIComponent(threadId)}`),
    revertThread: (
      threadId: string,
      beforeTurnId: string,
      expectedTurnIds: string[],
    ) =>
      requestThread(
        `/agent/codex/threads/${encodeURIComponent(threadId)}/revert`,
        { beforeTurnId, expectedTurnIds },
      ),
    async turnAttachment(id: string, signal: AbortSignal): Promise<Blob> {
      const response = await fetchImpl(
        endpoint + "/agent/attachments/" + encodeURIComponent(id),
        {
          headers: scopeHeaders,
          signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
          cache: "no-store",
        },
      );
      if (!response.ok) throw new Error("当前会话的附件已不可用。");
      const blob = await response.blob();
      if (
        !/^image\/(png|jpeg|webp)$/.test(blob.type) ||
        !blob.size ||
        blob.size > 25 * 1024 * 1024
      )
        throw new Error("附件格式或大小无效。");
      return blob;
    },
    async generatedImage(threadId: string, itemId: string): Promise<Blob> {
      const response = await fetchImpl(
        endpoint +
          `/agent/codex/generated-image/${encodeURIComponent(threadId)}/${encodeURIComponent(itemId)}`,
        {
          headers: scopeHeaders,
          signal: options.signal
            ? AbortSignal.any([options.signal, AbortSignal.timeout(60000)])
            : AbortSignal.timeout(60000),
          cache: "no-store",
        },
      );
      if (!response.ok)
        throw new Error(`无法读取 Codex 生图结果（HTTP ${response.status}）`);
      const blob = await response.blob();
      if (
        !/^image\/(png|jpeg|webp)$/.test(blob.type) ||
        blob.size > 25 * 1024 * 1024 ||
        !blob.size
      )
        throw new Error("Codex 图片格式或大小无效");
      return blob;
    },
    models: () => request<{ data: AgentModel[] }>("/agent/codex/models"),
    usage: () =>
      request<Parameters<typeof import("./agentUsage.ts").parseAgentUsage>[0]>(
        "/agent/codex/usage",
      ),
  };
}
export type AgentApi = ReturnType<typeof createAgentApi>;
