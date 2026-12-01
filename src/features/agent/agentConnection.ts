import {
  attachmentNodeBatch,
  nativeAgentToolNames,
  type NativeAgentToolName,
} from "../../domain/nativeAgentTools.ts";
/** Codex 会话、具名 SSE 与 KK 画布桥的应用级 store。 */
import { sanitizeExternalContextPayload } from "../../domain/contextFirewall.ts";
import { memoryService } from "../memory/index.ts";
import {
  isConfigToolName,
  safeConfigToolResult,
  type ConfigToolName,
} from "../../domain/configTools.ts";
import { agentAnswerabilityError } from "./agentAnswerability.ts";
import {
  createAgentTurnControl,
  rejectTurnTool,
  restoreRunningTurn,
} from "./agentTurnControl.ts";
import {
  AgentOpExecutionError,
  type AgentOpExecutionContext,
} from "./agentToolRuntime.ts";
import type { ConfirmationCheckpoint } from "../../domain/agentWorkflow.ts";
import type { LoopStopReason } from "../../domain/agentLoop.ts";
import type { StatuslineListener } from "./statuslineIpc.ts";
import {
  signalPipeline,
  type AgentCheckpointState,
  type AgentTurnReceipt,
} from "../../../packages/creation-contracts/index.ts";
import {
  checkpointOutcome,
  checkpointSignal,
  createAgentSignalProjection,
  finishedTurnSignal,
  projectAgentSignal,
  type AgentWorkEvent,
} from "./agentSignalProjection.ts";
import {
  AGENT_CONNECT_TIMEOUT_MS,
  AGENT_DEFAULT_URL,
  type AgentApprovalDecision,
  type AgentApprovalRequest,
  type AgentChatItem,
  type AgentConversationState,
  type AgentEvent,
  type AgentModel,
  type AgentPermissionMode,
  type AgentReasoningEffort,
  type CanvasAgentOp,
  type CanvasAgentSnapshot,
  type AgentTurnResponse,
  type AgentThreadResponse,
  type ChatScope,
  type AgentExecutionScope,
} from "./agentTypes.ts";
import {
  AgentApiError,
  AgentHistoryError,
  agentEndpoint,
  createAgentApi,
  type AgentApi,
} from "./agentApi.ts";
import {
  agentEventThreadId,
  applyAgentFrame,
  formatAgentActivity,
  hasBoundAgentTurn,
  mergeRetainedMessage,
  agentActivityMessage,
  matchTerminalReceipt,
  settleAgentTurnMessages,
  settleHistoryMessages,
} from "./agentEvents.ts";
import {
  createAgentEventStream,
  type EventSourceLike,
} from "./agentEventStream.ts";
export type { EventSourceLike } from "./agentEventStream.ts";
import {
  parseAgentUsage,
  isAgentQuotaExhausted,
  type AgentUsageWindow,
} from "./agentUsage.ts";
import {
  generatedImageItems,
  generatedImageId,
  generatedImageSource,
  reportedImageModel,
  buildTurnMessageMetadata,
} from "./agentImages.ts";
import {
  prepareAgentAttachments,
  type AgentDraftAttachment,
} from "./agentAttachments.ts";
import { resolveCodexModel } from "./agentModelSelection.ts";
import type { ModelSelection } from "../../domain/modelSelection.ts";
import {
  createTurnFreezingController,
  type AgentActionState,
} from "./agentTurnFreezing.ts";
export type {
  AgentActionState,
  TurnFreezingController,
} from "./agentTurnFreezing.ts";
import {
  codexGenerationPrompt,
  codexReasoningModel,
} from "./codexGeneration.ts";
import { compileStructuredPrompt } from "../prompts/index.ts";
export interface AgentOpResult {
  stopReason?: LoopStopReason;
  outputs?: Array<{ operationIndex: number; data: unknown }>;
  applied: CanvasAgentOp[];
  rejected: Array<{ op: CanvasAgentOp; reason: string }>;
  tasks?: Array<{ taskId: string; nodeId: string; status: string }>;
}
export interface AgentBridge {
  getCreativeMode?(): import("../../../packages/creation-contracts/index.ts").CreativeContextMode;
  guardCreativeInstruction?(
    mode: import("../../../packages/creation-contracts/index.ts").CreativeContextMode,
    instruction: string,
    direction: string,
    assetIds: string[],
    traceId: string,
  ): Promise<string>;
  importAttachmentNodes?(
    input: ReturnType<typeof attachmentNodeBatch.parse>,
    read: (id: string) => Promise<Blob>,
    signal: AbortSignal,
  ): Promise<unknown>;
  getMcpTools?(): import("../mcp/index.ts").ProjectedMcpCatalog;
  subscribeMcpTools?(listener: () => void): () => void;
  executeMcpTool?(
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<unknown>;
  executeConfigTool?(
    name: string,
    input: unknown,
    signal?: AbortSignal,
  ): Promise<Record<string, unknown>>;
  executeReversePromptFlow?(
    input: unknown,
    signal?: AbortSignal,
  ): Promise<Record<string, unknown>>;
  executeGetResult?(
    input: unknown,
    signal?: AbortSignal,
  ): Promise<Record<string, unknown>>;
  subscribeStatusline?(listener: StatuslineListener): () => void;
  getChatScope?(): ChatScope | null;
  getExecutionAdapter?(): string | undefined;
  getExecutionBlockReason?(): string | undefined;
  getModelAllowlist?(): readonly string[] | undefined;
  readAgentThread?(): string | undefined;
  saveAgentThread?(threadId: string, projectId: string): void | Promise<void>;
  knownAgentProjects?(): readonly {
    projectId: string;
    chatId?: string | null;
    threadId?: string;
  }[];
  readAgentMessages?(): AgentChatItem[];
  saveAgentMessages?(
    messages: AgentChatItem[],
    scope: ChatScope,
  ): void | Promise<void>;
  readGoogleConversation?():
    import("../../domain/googleConversation.ts").GoogleConversation | undefined;
  saveGoogleConversation?(
    record: import("../../domain/googleConversation.ts").GoogleConversation,
    projectId: string,
  ): void;
  hasGeneratedImage?(id: string): boolean;
  importGeneratedImage?(input: {
    id: string;
    blob: Blob;
    projectId: string;
    signal: AbortSignal;
    sourceNodeId?: string;
    provider?: "Google Gemini";
    model?: string;
    effectiveModel?: string;
  }): Promise<void>;
  getSnapshot(): CanvasAgentSnapshot | null;
  applyOps(
    ops: CanvasAgentOp[],
    context?: AgentOpExecutionContext,
  ): AgentOpResult | Promise<AgentOpResult>;
}
export type AgentConnectionStatus =
  "disconnected" | "connecting" | "connected" | "error";
export interface AgentConnectionState {
  connectionRevision: number;
  preparing: boolean;
  endpoint: string;
  token: string;
  status: AgentConnectionStatus;
  activity: string;
  error: string | null;
  clientId: string;
  conversation: AgentConversationState | null;
  messages: AgentChatItem[];
  lastTurnReceipt?: AgentTurnReceipt;
  pendingApproval: AgentApprovalRequest | null;
  sending: boolean;
  lastConnectedAt: number | null;
  protocolVersion?: number;
  models: AgentModel[];
  usage: AgentUsageWindow[];
  usageError: string | null;
  usageCheckedAt?: number;
  canvasNodeId?: string;
  freezingState: AgentActionState;
}
export interface AgentConnectionOptions {
  prepareAttachments?: typeof prepareAgentAttachments;
  eventSourceFactory?: (url: string, token?: string) => EventSourceLike;
  fetcher?: typeof fetch;
  clientId?: string;
  storage?: AgentStorage;
  connectTimeoutMs?: number;
}
export type AgentStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export const safeStorage: AgentStorage =
  typeof localStorage !== "undefined"
    ? localStorage
    : {
        getItem(key: string) {
          return globalThis.__agentMemoryStorage?.get(key) ?? null;
        },
        setItem(key: string, value: string) {
          (globalThis.__agentMemoryStorage ??= new Map()).set(key, value);
        },
        removeItem(key: string) {
          globalThis.__agentMemoryStorage?.delete(key);
        },
      };
declare global {
  var __agentMemoryStorage: Map<string, string> | undefined;
}

const PERMISSION_MODE_KEY = "canvas-agent-permission-mode";
const MODEL_KEY = "canvas-agent-model";
const EFFORT_KEY = "canvas-agent-reasoning-effort";
const preferenceListeners = new Set<() => void>();
export function subscribeAgentPreferences(listener: () => void) {
  preferenceListeners.add(listener);
  return () => {
    preferenceListeners.delete(listener);
  };
}

export function readPermissionMode(): AgentPermissionMode {
  const value = safeStorage.getItem(PERMISSION_MODE_KEY);
  return value === "automatic" || value === "full" ? value : "request";
}
export function writePermissionMode(mode: AgentPermissionMode): void {
  safeStorage.setItem(PERMISSION_MODE_KEY, mode);
  preferenceListeners.forEach((listener) => listener());
}
export function readAgentModel(): string | undefined {
  return safeStorage.getItem(MODEL_KEY) ?? undefined;
}
export function writeAgentModel(model: string | undefined): void {
  if (model) safeStorage.setItem(MODEL_KEY, model);
  else safeStorage.removeItem(MODEL_KEY);
}
export function readAgentEffort(): AgentReasoningEffort | "" {
  const value = safeStorage.getItem(EFFORT_KEY) as AgentReasoningEffort | "";
  return value ? value : "";
}
export function writeAgentEffort(effort: AgentReasoningEffort | ""): void {
  if (effort) safeStorage.setItem(EFFORT_KEY, effort);
  else safeStorage.removeItem(EFFORT_KEY);
}

const KK_INSTRUCTIONS = `你是 KK Design 的主 Agent。用工具清单、kk_get_capabilities 和 kk_get_runtime_context 核对当前宿主，再读取画布并操作。只调用已暴露的工具。
将本轮附件放入画布时用 canvas_create_attachment_nodes。反推时先观察用户提供的原图，将基于原图写出的提示词交给 canvas_create_reverse_prompt_flow。
生成只使用用户授权的模型和通道。任务 ID 代表已受理，通过 canvas_get_result 核对最终状态。用户明确选择 Codex 内置生图时，可使用其内置工具，KK 将实际完成的图归档。
`;
export function createAgentConnection(options: AgentConnectionOptions = {}) {
  const turnFreezing = createTurnFreezingController();
  const projection = createAgentSignalProjection();
  const clientId = options.clientId ?? crypto.randomUUID();
  const clientBinding = crypto.randomUUID();
  const storage = options.storage ?? safeStorage;
  storage.removeItem("canvas-agent-token");
  let state: AgentConnectionState = {
    connectionRevision: 0,
    preparing: false,
    endpoint: storage.getItem("canvas-agent-url") ?? AGENT_DEFAULT_URL,
    token: "",
    status: "disconnected",
    activity: "",
    error: null,
    clientId,
    conversation: null,
    messages: [],
    pendingApproval: null,
    sending: false,
    lastConnectedAt: null,
    models: [],
    usage: [],
    usageError: null,
    freezingState: "idle",
  };
  const view = {};
  let unsubscribeMcpTools: (() => void) | undefined;
  let api: AgentApi | null = null;
  let source: EventSourceLike | null = null;
  let controller: AbortController | null = null;
  const turnControl = createAgentTurnControl();
  let pendingTurn:
    | {
        clientMessageId: string;
        threadId: string;
        model?: string;
        externalSignal?: AbortSignal;
        memory?: { text: string; projectId?: string; mutationVersion: number };
      }
    | undefined;
  let bridge: AgentBridge | null = null;
  let unsubscribeStatusline: (() => void) | undefined;
  let epoch = 0;
  let projectId = "";
  let connectedScopeKey = "";
  let executionScope: AgentExecutionScope | undefined;
  let turnModelAllowlist: readonly string[] | undefined;
  let initializing = false;
  let connectionFlight: { promise: Promise<void>; ready: boolean } | null =
    null;
  let rejectHello: ((error: Error) => void) | null = null;
  const handledTools = new Map<string, Promise<void>>();
  const imageImports = new Map<string, Promise<void>>();
  let toolQueue = Promise.resolve();
  let toolReceiptError: string | null = null;
  const approvals = new Map<string, AgentApprovalRequest>();
  const localApprovals = new Map<
    string,
    (allowed: boolean, outcome?: AgentCheckpointState) => void
  >();
  const patch = (next: Partial<AgentConnectionState>) => {
    state = { ...state, ...next };
    void signalPipeline.publish(view, "agent.state", undefined);
  };
  turnFreezing.subscribe(() => {
    patch({ freezingState: turnFreezing.getState().state });
  });
  const errorText = (error: unknown) =>
    error instanceof Error ? error.message : "Agent 请求失败";
  const currentProject = () => bridge?.getSnapshot()?.projectId ?? "";
  const currentChatScope = (): ChatScope | null =>
    bridge?.getChatScope?.() ??
    (currentProject() ? { projectId: currentProject(), chatId: null } : null);
  const currentScopeKey = () => {
    const scope = currentChatScope();
    return scope ? JSON.stringify([scope.projectId, scope.chatId]) : "";
  };
  function getExecutionBlockReason(): string | undefined {
    return (
      bridge?.getExecutionBlockReason?.() ??
      (bridge?.getExecutionAdapter?.() &&
      bridge.getExecutionAdapter() !== "codex"
        ? "当前聊天未选择 Codex，旧连接已停止。"
        : undefined) ??
      (state.status !== "disconnected" &&
      currentScopeKey() !== connectedScopeKey
        ? "项目或聊天已切换，请重新连接；原会话身份已保留。"
        : undefined)
    );
  }
  function isCurrent(version: number): boolean {
    if (version !== epoch) return false;
    if (getExecutionBlockReason()) {
      syncProject();
      return false;
    }
    return currentScopeKey() === connectedScopeKey;
  }
  function syncProject() {
    if (state.status !== "disconnected" && getExecutionBlockReason())
      disconnect();
    else if (state.status === "disconnected")
      patch({ messages: bridge?.readAgentMessages?.() ?? [] });
  }
  const scopedKey = () =>
    currentChatScope()?.chatId != null
      ? connectedScopeKey
      : projectId || "workspace";
  const threadKey = () => "kk-agent-thread:" + scopedKey();
  const preparationKey = () => "kk-agent-preparation:" + scopedKey();
  function preparationOwners(): string[] {
    try {
      const owners: unknown = JSON.parse(
        storage.getItem(preparationKey()) ?? "[]",
      );
      return Array.isArray(owners)
        ? owners
            .filter(
              (id): id is string =>
                typeof id === "string" && /^[A-Za-z0-9_-]{1,160}$/.test(id),
            )
            .slice(-8)
        : [];
    } catch {
      return [];
    }
  }
  function stopTransport() {
    if (executionScope) projection.closeScope(executionScope);
    executionScope = undefined;
    unsubscribeMcpTools?.();
    unsubscribeMcpTools = undefined;
    turnFreezing.reset();
    turnControl.controller.abort();
    pendingTurn = undefined;
    epoch++;
    turnModelAllowlist = undefined;
    approvals.clear();
    patch({
      connectionRevision: epoch,
      lastTurnReceipt: undefined,
      preparing: false,
      pendingApproval: null,
    });
    controller?.abort();
    controller = null;
    source?.close();
    source = null;
    api = null;
    rejectHello?.(new Error("连接已取消"));
    rejectHello = null;
    handledTools.clear();
  }
  function disconnect() {
    connectionFlight = null;
    stopTransport();
    patch({
      status: "disconnected",
      conversation: null,
      messages: bridge?.readAgentMessages?.() ?? [],
      pendingApproval: null,
      sending: false,
      activity: "",
      error: null,
      models: [],
      canvasNodeId: undefined,
      usage: [],
      usageError: null,
      usageCheckedAt: undefined,
    });
  }
  function fail(error: unknown) {
    connectionFlight = null;
    stopTransport();
    patch({
      status: "error",
      sending: false,
      error: errorText(error),
      activity: "连接或执行失败",
    });
  }
  function message(item: AgentChatItem) {
    const existing = state.messages.find(
      (x) =>
        (x.id === item.id &&
          (!x.turnId || !item.turnId || x.turnId === item.turnId) &&
          (!x.threadId || !item.threadId || x.threadId === item.threadId)) ||
        Boolean(
          x.turnId &&
          x.turnId === item.turnId &&
          ((x.itemId ?? x.id) === (item.itemId ?? item.id) ||
            Boolean(
              item.itemId && x.activityItems?.[item.itemId] !== undefined,
            )) &&
          (!x.threadId || !item.threadId || x.threadId === item.threadId),
        ) ||
        Boolean(
          item.clientMessageId && x.clientMessageId === item.clientMessageId,
        ),
    );
    const merged = mergeRetainedMessage(existing, item);
    patch({
      messages: existing
        ? state.messages.map((x) => (x === existing ? merged : x))
        : [...state.messages, merged],
    });
    void persistMessages().catch(() => undefined);
    return merged;
  }
  async function persistMessages(): Promise<void> {
    const scope = executionScope;
    const owner = turnControl.controller;
    if (!scope || !currentChatScope() || getExecutionBlockReason()) return;
    try {
      await bridge?.saveAgentMessages?.(state.messages, scope);
    } catch (error) {
      if (executionScope === scope && owner === turnControl.controller) {
        toolReceiptError =
          "聊天记录保存未确认，已暂停后续操作；请先处理保存提示。";
        owner.abort();
        patch({ error: errorText(error) });
      }
      throw error;
    }
  }
  function project(event: AgentWorkEvent, version = epoch) {
    const scope = executionScope;
    if (!scope || version !== epoch) return;
    const projected = projectAgentSignal(
      event,
      scope,
      state.conversation?.threadId,
      [state.token, clientBinding],
    );
    if (!projected) return;
    projection.publish(
      projected,
      () =>
        version === epoch &&
        scope === executionScope &&
        !getExecutionBlockReason(),
    );
  }
  function completeApproval(requestId: string, decision: string) {
    const approval = approvals.get(requestId);
    if (!approval) return;
    approvals.delete(requestId);
    project(checkpointSignal(approval, checkpointOutcome(decision)));
  }
  function handle(event: AgentEvent) {
    if (getExecutionBlockReason()) {
      syncProject();
      return;
    }
    const threadId = agentEventThreadId(event);
    const activeThreadId = state.conversation?.threadId;
    if (threadId && activeThreadId && threadId !== activeThreadId) return;
    const version = epoch;
    switch (event.kind) {
      case "token_usage": {
        const target = state.messages.find(
          (m) => m.turnId === event.turnId && m.role === "user",
        );
        if (target) message({ ...target, tokenUsage: event.usage });
        project(event, version);
        break;
      }
      case "conversation":
        if (
          !initializing &&
          state.conversation?.threadId &&
          event.conversation.threadId !== state.conversation.threadId
        ) {
          fail(new Error("服务会话已被其他窗口切换，请重新连接当前项目。"));
          return;
        }
        patch({
          conversation: event.conversation,
          ...(event.conversation.status === "running" ? { sending: true } : {}),
        });
        break;
      case "message": {
        const item = message(event.item);
        project({ kind: "message", item }, version);
        break;
      }
      case "activity": {
        const text = formatAgentActivity(event.itemType, event.item);
        patch({ activity: text });
        message(agentActivityMessage(event, state.conversation?.threadId));
        project(event, version);
        break;
      }
      case "turn_started":
        startObservedTurn(event, version);
        break;
      case "terminal":
        settleObservedTurn(event);
        break;
      case "approval":
        if (!turnControl.owns(event.approval.turnId)) break;
        if (!approvals.has(event.approval.requestId))
          project(checkpointSignal(event.approval, "pending"));
        approvals.set(event.approval.requestId, event.approval);
        patch({ pendingApproval: approvals.values().next().value ?? null });
        break;
      case "approval_resolved":
        if (!turnControl.owns(event.turnId)) break;
        completeApproval(event.requestId, event.decision);
        patch({ pendingApproval: approvals.values().next().value ?? null });
        break;
      case "codex":
        if (!turnControl.owns(event.turnId)) break;
        if (event.busy) patch({ sending: true });
        else if (state.sending && !initializing) {
          turnControl.finish(event.turnId);
          void finishTurn({ kind: "terminal", status: "completed" });
        }
        break;
      case "bootstrap":
        if (event.type === "codex.prepare_failed")
          fail(new Error(event.error || "Codex 启动失败，请检查登录状态。"));
        break;
      case "tool_call":
        if (api && !turnControl.acceptsTool(event.turnId)) {
          rejectTurnTool(
            event,
            api,
            handledTools,
            "工具调用的回合已切换，未执行。",
          );
          break;
        }
        if (!handledTools.has(event.requestId)) {
          const signal = turnControl.controller.signal;
          // Wait for the prior receipt to prevent duplicate writes under a new request ID.
          const run = toolQueue.then(async () => {
            if (!isCurrent(version) || signal.aborted || toolReceiptError)
              return;
            await turnFreezing.awaitUnfrozen();
            if (!isCurrent(version) || signal.aborted || toolReceiptError)
              return;
            const endStep = turnFreezing.beginStep(event.requestId);
            try {
              await handleTool(event.requestId, event.name, event.input, {
                threadId: event.threadId,
                turnId: event.turnId,
              });
            } finally {
              endStep();
            }
          });
          toolQueue = run.catch(() => undefined);
          handledTools.set(event.requestId, run);
          void run.finally(() => {
            if (handledTools.size > 128)
              handledTools.delete(handledTools.keys().next().value!);
          });
        }
        break;
    }
  }
  function startObservedTurn(
    event: Extract<AgentEvent, { kind: "turn_started" }>,
    version: number,
  ) {
    const { threadId, turnId } = event;
    if (!threadId || !turnId) return;
    const local = hasBoundAgentTurn(
      state.messages,
      pendingTurn,
      threadId,
      turnId,
    );
    const origin = turnControl.start(turnId, local);
    if (!origin) return;
    project({ ...event, kind: "turn", status: "running" }, version);
    if (origin === "background") {
      pendingTurn = undefined;
      turnModelAllowlist = currentChatScope()?.chatId != null ? [] : undefined;
      turnFreezing.onTurnStart();
      patch({
        sending: true,
        error: toolReceiptError,
        pendingApproval: approvals.values().next().value ?? null,
      });
    }
  }
  function settleObservedTurn(
    event: Extract<AgentEvent, { kind: "terminal" }>,
  ) {
    if (!turnControl.owns(event.turnId)) return;
    const pending = pendingTurn;
    const receipt = matchTerminalReceipt(
      event,
      pending,
      state.messages,
      turnControl.controller.signal,
      pending?.externalSignal,
    );
    if (
      pending &&
      event.threadId &&
      event.turnId &&
      !receipt &&
      !event.fallback
    )
      return;
    if (receipt || event.fallback) pendingTurn = undefined;
    turnControl.finish(event.turnId);
    void finishTurn(event, receipt, pending?.memory);
  }
  async function syncGeneratedImages(
    messages?: AgentChatItem[],
  ): Promise<void> {
    const activeApi = api,
      activeBridge = bridge,
      threadId = state.conversation?.threadId,
      boundProject = projectId,
      version = epoch,
      signal = controller?.signal;
    if (
      !activeApi ||
      !activeBridge?.importGeneratedImage ||
      !threadId ||
      !signal
    )
      return;
    const history =
      messages ?? (await activeApi.readThread(threadId)).messages ?? [];
    for (const item of generatedImageItems(history)) {
      const id = generatedImageId(threadId, item.itemId ?? item.id);
      if (!isCurrent(version) || signal.aborted) return;
      if (
        activeBridge.hasGeneratedImage?.(id) ||
        activeBridge.getSnapshot()?.nodes.some((node) => node.id === id)
      )
        continue;
      const importKey = `${version}:${id}`;
      const pending = imageImports.get(importKey);
      if (pending) {
        await pending;
        continue;
      }
      const importing = (async () => {
        const blob = await activeApi.generatedImage(
          threadId,
          item.itemId ?? item.id,
        );
        if (!isCurrent(version) || signal.aborted) return;
        await activeBridge.importGeneratedImage!({
          id,
          blob,
          projectId: boundProject,
          signal,
          sourceNodeId: generatedImageSource(history, item, boundProject),
          ...(reportedImageModel(item)
            ? { effectiveModel: reportedImageModel(item) }
            : {}),
        });
        if (isCurrent(version) && !signal.aborted) {
          project({
            kind: "image",
            threadId,
            turnId: item.turnId,
            itemId: item.itemId ?? item.id,
            nodeId: id,
          });
        }
      })();
      imageImports.set(importKey, importing);
      try {
        await importing;
      } finally {
        if (imageImports.get(importKey) === importing)
          imageImports.delete(importKey);
      }
    }
  }
  async function finishTurn(
    event: Extract<AgentEvent, { kind: "terminal" }>,
    receipt?: AgentTurnReceipt,
    memory?: NonNullable<typeof pendingTurn>["memory"],
  ): Promise<void> {
    const version = epoch;
    const finishing = turnControl.controller;
    let error = toolReceiptError ?? event.error ?? null;
    for (const settle of localApprovals.values()) settle(false);
    for (const requestId of approvals.keys())
      completeApproval(requestId, "cancel");
    try {
      await syncGeneratedImages();
    } catch (failure) {
      error = errorText(failure) + "；请重新连接以重试归档，勿重复生成。";
    }
    if (!isCurrent(version)) return;
    const sameTurn = finishing === turnControl.controller;
    if (sameTurn && event.status === "completed") error ??= state.error;
    const finished = finishedTurnSignal(event, error);
    if (finished) project(finished, version);
    if (receipt) {
      if (error) receipt.status = "failed";
      if (receipt.status === "completed" && memory)
        void memoryService.ingestMessage(
          memory.text,
          "user",
          {
            sourceThreadId: receipt.threadId,
            sourceTurnId: receipt.turnId,
            sourceProjectId: memory.projectId,
          },
          memory.mutationVersion,
        );
    }
    if (!sameTurn) return;
    turnFreezing.onTurnComplete(
      event.status === "completed" ? "completed" : "failed",
    );
    patch({
      sending: false,
      pendingApproval: null,
      activity: event.status === "completed" ? "本轮已完成" : "本轮已结束",
      error,
      ...(receipt ? { lastTurnReceipt: receipt } : {}),
      canvasNodeId: undefined,
      messages: settleAgentTurnMessages(state.messages, event),
    });
    if (error) message({ id: crypto.randomUUID(), role: "error", text: error });
    void persistMessages().catch(() => undefined);
    void refreshUsage();
  }
  async function handleUnconfirmedReceipt(
    activeApi: AgentApi,
    owner: AbortController,
    version: number,
    error: string,
  ): Promise<void> {
    if (
      !isCurrent(version) ||
      owner !== turnControl.controller ||
      turnControl.settled
    )
      return;
    const threadId = state.conversation?.threadId;
    const requestInterrupt = !owner.signal.aborted;
    toolReceiptError = error;
    owner.abort();
    patch({ error });
    if (
      requestInterrupt &&
      isCurrent(version) &&
      owner === turnControl.controller
    )
      await activeApi.interrupt(threadId).catch(() => undefined);
  }
  async function handleConfigTool(
    requestId: string,
    name: ConfigToolName,
    input: Record<string, unknown>,
    turn: { threadId?: string; turnId?: string },
  ) {
    const activeApi = api;
    const version = epoch;
    const owner = turnControl.controller;
    const { signal } = owner;
    if (!activeApi) return;
    const unconfirmed = (error: string) =>
      handleUnconfirmedReceipt(activeApi, owner, version, error);
    if (!bridge?.executeConfigTool) throw new Error("CONFIG_HOST_UNAVAILABLE");
    const result = safeConfigToolResult(
      name,
      await bridge.executeConfigTool(name, input, signal),
    );
    if (!isCurrent(version)) return;
    await activeApi
      .postToolResult({ requestId, ...turn, result })
      .catch(() =>
        unconfirmed(
          "配置回执未能确认，请重新读取配置；已写入的配置可用快照撤销。",
        ),
      );
    if (
      isCurrent(version) &&
      !signal.aborted &&
      ["applied", "restored"].includes(String(result.status))
    ) {
      message({
        id: "config:" + requestId,
        role: "system",
        text: `已修改，可撤销。快照：${String(result.snapshotId)}`,
        ...turn,
      });
      void persistMessages().catch(() => undefined);
    }
    return;
  }
  async function handleTool(
    requestId: string,
    name: string,
    input: Record<string, unknown>,
    turn: { threadId?: string; turnId?: string },
  ) {
    const activeApi = api;
    const version = epoch;
    const owner = turnControl.controller;
    const { signal } = owner;
    if (!activeApi) return;
    const unconfirmed = (error: string) =>
      handleUnconfirmedReceipt(activeApi, owner, version, error);
    try {
      if (currentProject() !== projectId)
        throw new Error("项目已切换，未执行旧会话操作。");
      if (isConfigToolName(name)) {
        await handleConfigTool(requestId, name, input, turn);
        return;
      }
      if (
        bridge?.executeMcpTool &&
        bridge.getMcpTools?.().tools.some((tool) => tool.name === name)
      ) {
        const result = await bridge.executeMcpTool(name, input, signal);
        if (!isCurrent(version)) return;
        await activeApi.postToolResult({ requestId, ...turn, result });
        return;
      }
      if (!(nativeAgentToolNames as readonly string[]).includes(name))
        throw new Error("KK 尚未接入工具 " + name);
      const tool = name as NativeAgentToolName;
      if (tool === "canvas_create_attachment_nodes") {
        if (!bridge?.importAttachmentNodes)
          throw new Error("ATTACHMENT_HOST_UNAVAILABLE");
        const result = await bridge.importAttachmentNodes(
          attachmentNodeBatch.parse(input),
          (id) => activeApi.turnAttachment(id, signal),
          signal,
        );
        if (!isCurrent(version) || signal.aborted) return;
        await activeApi.postToolResult({ requestId, ...turn, result });
        await activeApi.postState(bridge.getSnapshot()).catch(() => undefined);
        return;
      }
      if (tool === "canvas_create_reverse_prompt_flow") {
        if (!bridge?.executeReversePromptFlow)
          throw new Error("REVERSE_PROMPT_HOST_UNAVAILABLE");
        const result = await bridge.executeReversePromptFlow(input, signal);
        if (!isCurrent(version)) return;
        await activeApi
          .postToolResult({ requestId, ...turn, result })
          .catch(() =>
            unconfirmed("反推提示词流程回执未确认，请核对画布状态。"),
          );
        if (!isCurrent(version) || signal.aborted) return;
        await activeApi.postState(bridge.getSnapshot()).catch(() => undefined);
        return;
      }
      if (tool === "canvas_get_result") {
        if (!bridge?.executeGetResult)
          throw new Error("GET_RESULT_HOST_UNAVAILABLE");
        const result = await bridge.executeGetResult(input, signal);
        if (!isCurrent(version)) return;
        await activeApi
          .postToolResult({ requestId, ...turn, result })
          .catch(() => unconfirmed("读取生成结果回执未确认。"));
        return;
      }
      if (tool === "generation_get_status") {
        if (!bridge?.executeMcpTool)
          throw new Error("GENERATION_STATUS_HOST_UNAVAILABLE");
        const result = await bridge.executeMcpTool(
          "kk_creation_task_status",
          input,
          signal,
        );
        if (isCurrent(version))
          await activeApi.postToolResult({ requestId, ...turn, result });
        return;
      }
      tool satisfies "canvas_apply_ops";
      if (!bridge || !Array.isArray(input.ops))
        throw new Error("没有可操作的画布或操作参数无效");
      const result = await bridge.applyOps(input.ops as CanvasAgentOp[], {
        signal,
        ...(typeof input.expectedRevision === "number" &&
        typeof input.idempotencyKey === "string"
          ? {
              mutation: {
                expectedRevision: input.expectedRevision,
                idempotencyKey: input.idempotencyKey,
              },
            }
          : {}),
        modelAllowlist: turnModelAllowlist,
        ...(pendingTurn?.threadId === turn.threadId
          ? { textModel: pendingTurn?.model }
          : {}),
        confirmPlan: (checkpoint, signal) =>
          requestPlanApproval(checkpoint, signal, turn),
      });
      if (!isCurrent(version)) return;
      await activeApi
        .postToolResult({
          requestId,
          ...turn,
          result: {
            ok: result.stopReason
              ? result.stopReason === "done"
              : result.rejected.length === 0,
            applied: result.applied.length,
            rejected: result.rejected.map((x) => x.reason),
            tasks: result.tasks ?? [],
            ...(result.stopReason && { stopReason: result.stopReason }),
            ...(result.outputs?.length ? { outputs: result.outputs } : {}),
          },
        })
        .catch(() =>
          unconfirmed(
            "画布操作已执行，但回执未确认。本轮写入已停止；请核对任务记录后重新连接，避免重复生成。",
          ),
        );
      if (!isCurrent(version) || signal.aborted) return;
      await activeApi.postState(bridge.getSnapshot()).catch(() => undefined);
    } catch (error) {
      const text = isConfigToolName(name)
        ? "CONFIG_HOST_FAILED"
        : errorText(error);
      if (isCurrent(version))
        await activeApi
          .postToolResult({
            requestId,
            ...turn,
            ...(error instanceof AgentOpExecutionError &&
            text !== "ERR_REV_CONFLICT" &&
            text !== "ERR_NODE_LOCKED"
              ? {
                  result: {
                    ok: false,
                    stopReason: error.stopReason,
                    error: text,
                  },
                }
              : { error: text }),
          })
          .catch(() => undefined);
    }
  }
  function requestPlanApproval(
    checkpoint: ConfirmationCheckpoint,
    signal: AbortSignal,
    turn: { threadId?: string; turnId?: string },
  ): Promise<boolean> {
    if (signal.aborted) return Promise.resolve(false);
    if (readPermissionMode() !== "request") return Promise.resolve(true);
    return new Promise((resolve) => {
      const requestId = "kk-plan-" + checkpoint.checkpointId;
      const settle = (
        allowed: boolean,
        outcome: AgentCheckpointState = allowed ? "accepted" : "cancelled",
      ) => {
        signal.removeEventListener("abort", cancel);
        localApprovals.delete(requestId);
        const approval = approvals.get(requestId);
        approvals.delete(requestId);
        if (approval) project(checkpointSignal(approval, outcome));
        patch({ pendingApproval: approvals.values().next().value ?? null });
        resolve(allowed);
      };
      const cancel = () => settle(false);
      localApprovals.set(requestId, settle);
      signal.addEventListener("abort", cancel, { once: true });
      const approval = {
        requestId,
        method: "执行画布计划",
        threadId: turn.threadId,
        turnId: turn.turnId,
        reason: `${checkpoint.plan.items.length} 项操作：${checkpoint.plan.userPrompt}。生成使用当前配置的模型；删除和已受理生成可能无法撤销。`,
      };
      approvals.set(requestId, approval);
      project(checkpointSignal(approval, "pending"));
      patch({ pendingApproval: approvals.values().next().value ?? null });
    });
  }
  function connectShared(
    newConversation = false,
    newProjectId?: string,
  ): Promise<void> {
    if (
      newConversation &&
      currentChatScope()?.chatId != null &&
      (newProjectId !== currentChatScope()?.projectId ||
        !bridge?.readAgentThread ||
        bridge.readAgentThread())
    ) {
      patch({
        error: "当前聊天的 Agent 线程不可替换，请继续当前聊天。",
      });
      return Promise.resolve();
    }
    if (connectionFlight && (!newConversation || !connectionFlight.ready))
      return connectionFlight.promise;
    let resolve!: () => void;
    let reject!: (error: unknown) => void;
    const flight = {
      promise: new Promise<void>((done, failed) => {
        resolve = done;
        reject = failed;
      }),
      ready: false,
    };
    // Publish before connect notifies synchronous subscribers.
    connectionFlight = flight;
    void connect(newConversation, () => {
      flight.ready = true;
    }).then(
      () => {
        if (connectionFlight === flight) connectionFlight = null;
        resolve();
      },
      (error) => {
        if (connectionFlight === flight) connectionFlight = null;
        reject(error);
      },
    );
    return flight.promise;
  }
  function awaitHelloHandshake(
    endpoint: string,
    activeApi: AgentApi,
    version: number,
    queuedEvents: AgentEvent[],
  ): Promise<Extract<AgentEvent, { kind: "hello" }>> {
    return new Promise<Extract<AgentEvent, { kind: "hello" }>>(
      (resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error("等待 Agent 握手超时")),
          options.connectTimeoutMs ?? AGENT_CONNECT_TIMEOUT_MS,
        );
        rejectHello = (error) => {
          clearTimeout(timeout);
          reject(error);
        };
        const streamUrl =
          endpoint +
          "/events?clientId=" +
          encodeURIComponent(clientId) +
          "&scope=" +
          encodeURIComponent(JSON.stringify(executionScope));
        source = options.eventSourceFactory
          ? options.eventSourceFactory(streamUrl, state.token)
          : createAgentEventStream(
              streamUrl,
              state.token,
              options.fetcher,
              clientBinding,
            );
        source.onmessage = (frame) => {
          if (!isCurrent(version)) return;
          applyAgentFrame(
            frame,
            executionScope,
            (event) => {
              if (event.kind === "hello") {
                clearTimeout(timeout);
                rejectHello = null;
                resolve(event);
              } else if (initializing && event.kind === "tool_call") {
                const error =
                  "KK 正在恢复连接，未执行本次画布操作。请在连接完成后确认是否需要重试。";
                if (rejectTurnTool(event, activeApi, handledTools, error))
                  queuedEvents.push({
                    kind: "message",
                    item: {
                      id: "recovery:" + event.requestId,
                      role: "error",
                      text: error,
                    },
                  });
              } else if (initializing) queuedEvents.push(event);
              else handle(event);
            },
            () =>
              fail(
                new Error("Agent 工具缺少冻结的线程或 turn 身份，当前未执行。"),
              ),
          );
        };
        source.onerror = (error) => {
          const failure =
            error ?? new Error("本地 Agent 连接已断开，请重连确认会话状态。");
          clearTimeout(timeout);
          reject(failure);
          if (isCurrent(version)) fail(failure);
        };
      },
    );
  }
  function resolveSavedThreadId(
    newConversation: boolean,
    remote: AgentConversationState | undefined,
  ): string | null {
    if (newConversation) return null;
    const localSaved =
      bridge?.readAgentThread?.() ||
      (currentChatScope()?.chatId == null
        ? storage.getItem(threadKey())
        : null);
    if (localSaved) return localSaved;
    if (
      remote?.threadId &&
      remote.scope &&
      remote.scope.projectId === executionScope?.projectId &&
      remote.scope.chatId === executionScope?.chatId
    )
      return remote.threadId;
    return null;
  }
  function verifyRemoteOwnership(
    newConversation: boolean,
    saved: string | null,
    hello: Extract<AgentEvent, { kind: "hello" }>,
  ): boolean {
    const remote = hello.conversation;
    if (
      (hello.busy || hello.pendingApprovals.length > 0) &&
      (newConversation || !saved || saved !== remote?.threadId)
    )
      throw new Error("Codex 当前有其他会话运行，未接管。请等待结束后重连。");
    const knownOwners = bridge
      ?.knownAgentProjects?.()
      .filter(
        (owner) =>
          (owner.threadId ||
            (owner.chatId == null
              ? storage.getItem("kk-agent-thread:" + owner.projectId)
              : null)) === remote?.threadId,
      );
    const knownOwner = knownOwners?.length === 1 ? knownOwners[0] : undefined;
    const initializeProject = Boolean(
      projectId &&
      !saved &&
      remote?.threadId &&
      knownOwner &&
      (knownOwner.projectId !== projectId ||
        (knownOwner.chatId ?? null) !== currentChatScope()?.chatId) &&
      ["ready", "warning"].includes(remote.status),
    );
    if (!newConversation && !saved && remote?.threadId && !initializeProject)
      throw new Error(
        "服务已有其他会话，未创建或替换。请在原项目继续，或明确点击新建 Agent 会话。",
      );
    return initializeProject;
  }
  async function rememberOwnership(
    version: number,
    conversation?: AgentConversationState | null,
  ) {
    if (!isCurrent(version) || !conversation?.threadId) return;
    if (
      typeof conversation.threadId !== "string" ||
      !/^[A-Za-z0-9_-]{1,160}$/.test(conversation.threadId)
    )
      throw new Error("Agent 返回了无效会话身份，未保存或接管。");
    // Ownership is a receipt for this operation, not a success badge. Save
    // it before history/model reads so a transient failure cannot orphan
    // the thread we just prepared. Native projects also retain the receipt.
    storage.setItem(threadKey(), conversation.threadId);
    storage.removeItem(preparationKey());
    if (projectId)
      await bridge?.saveAgentThread?.(conversation.threadId, projectId);
  }
  async function rememberThreadMutation(
    version: number,
    request: Promise<AgentThreadResponse>,
  ): Promise<AgentThreadResponse> {
    try {
      const response = await request;
      await rememberOwnership(version, response.conversation);
      return response;
    } catch (error) {
      if (error instanceof AgentHistoryError)
        await rememberOwnership(version, error.conversation);
      throw error;
    }
  }
  async function prepareEmptyRemoteConversation(
    activeApi: AgentApi,
    version: number,
    remote: AgentConversationState | undefined,
  ): Promise<AgentThreadResponse | null> {
    const ownedFailedPreparation =
      remote?.status === "failed" &&
      Boolean(remote.sourceClientId) &&
      preparationOwners().includes(remote.sourceClientId!);
    if (
      !remote ||
      (remote.status !== "idle" && !ownedFailedPreparation) ||
      remote.threadId
    )
      throw new Error("Agent 未返回可安全初始化的空会话，请更新服务后重连。");
    patch({ preparing: true });
    storage.setItem(
      preparationKey(),
      JSON.stringify(
        [...new Set([...preparationOwners(), clientId])].slice(-8),
      ),
    );
    let thread = await rememberThreadMutation(
      version,
      activeApi.prepareConversation(
        readPermissionMode(),
        remote,
        ownedFailedPreparation ? remote.sourceClientId : undefined,
      ),
    );
    if (!isCurrent(version)) return null;
    if (thread.conversation?.threadId)
      thread = {
        ...thread,
        ...(await activeApi.readThread(thread.conversation.threadId)),
        conversation: thread.conversation,
      };
    return thread;
  }
  async function openOrResumeConversationThread(
    activeApi: AgentApi,
    version: number,
    newConversation: boolean,
    initializeProject: boolean,
    saved: string | null,
    hello: Extract<AgentEvent, { kind: "hello" }>,
  ): Promise<AgentThreadResponse | null> {
    const remote = hello.conversation;
    if (newConversation || initializeProject) {
      return rememberThreadMutation(
        version,
        activeApi.newThread(readPermissionMode()),
      );
    }
    if (saved && saved === remote?.threadId) {
      await rememberOwnership(version, remote);
      if (!isCurrent(version)) return null;
      const retryOwnedPreparation =
        remote.status === "failed" &&
        !hello.busy &&
        hello.pendingApprovals.length === 0;
      if (retryOwnedPreparation) patch({ preparing: true });
      const thread = retryOwnedPreparation
        ? await rememberThreadMutation(
            version,
            activeApi.resumeThread(saved, readPermissionMode()),
          )
        : await activeApi.readThread(saved);
      thread.conversation ??= remote;
      return thread;
    }
    if (saved) {
      return rememberThreadMutation(
        version,
        activeApi.resumeThread(saved, readPermissionMode()),
      );
    }
    return prepareEmptyRemoteConversation(activeApi, version, remote);
  }
  function replayBufferedEvents(version: number, queuedEvents: AgentEvent[]) {
    // SSE may advance while the history/model reads are in flight. Replay in
    // order after seeding the snapshot, never overwrite it with stale hello.
    for (const event of queuedEvents) {
      if (!isCurrent(version)) return;
      if (
        event.kind === "conversation" &&
        event.conversation.revision < (state.conversation?.revision ?? 0)
      )
        continue;
      handle(event);
    }
  }
  async function finalizeConnectedSession(
    activeApi: AgentApi,
    version: number,
    saved: string | null,
    hello: Extract<AgentEvent, { kind: "hello" }>,
    thread: AgentThreadResponse,
    queuedEvents: AgentEvent[],
    ready: () => void,
  ): Promise<void> {
    const remote = hello.conversation;
    const conversation = thread.conversation ?? state.conversation;
    if (
      !conversation?.threadId ||
      !["ready", "warning", ...(hello.busy ? ["running"] : [])].includes(
        conversation.status,
      )
    )
      throw new Error(
        conversation?.error || "Codex 会话未就绪，请确认 Codex 已登录。",
      );
    const models = await activeApi.models();
    if (!isCurrent(version)) return;
    storage.setItem(threadKey(), conversation.threadId);
    if (thread.settledTurnIds?.length)
      await activeApi.acknowledgeHistory(
        conversation.threadId,
        thread.settledTurnIds,
      );
    if (!isCurrent(version)) return;
    if (saved && saved === remote?.threadId)
      for (const approval of hello.pendingApprovals) {
        approvals.set(approval.requestId, approval);
        project(checkpointSignal(approval, "pending"));
      }
    ready();
    patch({
      status: "connected",
      activity: "Codex 已就绪",
      conversation,
      messages: settleHistoryMessages(
        bridge?.readAgentMessages?.() ?? [],
        thread.messages ?? [],
      ),
      models: models.data ?? [],
      sending: hello.busy,
      preparing: false,
      pendingApproval: approvals.values().next().value ?? null,
      lastConnectedAt: Date.now(),
    });
    if (bridge?.saveAgentMessages) await persistMessages();
    if (!isCurrent(version)) return;
    restoreRunningTurn(hello.runningTurn, conversation.threadId, handle);
    initializing = false;
    replayBufferedEvents(version, queuedEvents);
    await refreshUsage();
    if (!isCurrent(version)) return;
    await syncGeneratedImages(thread.messages ?? []);
  }
  async function syncMcpTools(activeApi: AgentApi, version: number) {
    if (!bridge?.getMcpTools) return;
    let queue: Promise<unknown> = Promise.resolve();
    const send = () => {
      const publish = () =>
        isCurrent(version)
          ? activeApi.postMcpTools(bridge!.getMcpTools!())
          : undefined;
      queue = queue.then(publish, publish);
      return queue;
    };
    unsubscribeMcpTools = bridge.subscribeMcpTools?.(() => {
      void send().catch(() => {
        if (isCurrent(version))
          patch({
            error: "插件 MCP 目录同步失败，请重新连接；未确认工具不会执行。",
          });
      });
    });
    await send();
  }
  async function connect(
    newConversation: boolean,
    ready: () => void,
  ): Promise<void> {
    stopTransport();
    const version = epoch;
    projectId = currentProject();
    connectedScopeKey = currentScopeKey();
    const scope = currentChatScope();
    executionScope = scope
      ? { ...scope, epoch: crypto.randomUUID() }
      : {
          projectId: projectId || "workspace",
          chatId: null,
          epoch: crypto.randomUUID(),
        };
    // A resumed turn has no durable external-model grant receipt yet.
    turnModelAllowlist = currentChatScope()?.chatId != null ? [] : undefined;
    const queuedEvents: AgentEvent[] = [];
    toolQueue = Promise.resolve();
    toolReceiptError = null;
    turnControl.reset();
    initializing = true;
    patch({
      status: "connecting",
      activity: "正在连接 Codex…",
      error: null,
      messages: bridge?.readAgentMessages?.() ?? [],
      conversation: null,
      sending: false,
      models: [],
    });
    try {
      const blocked = getExecutionBlockReason();
      if (blocked) throw new Error(blocked);
      const endpoint = agentEndpoint(state.endpoint);
      storage.setItem("canvas-agent-url", endpoint);
      controller = new AbortController();
      const activeApi = createAgentApi({
        endpoint,
        token: state.token,
        clientId,
        clientBinding,
        fetcher: options.fetcher,
        signal: controller.signal,
        scope: executionScope,
      });
      api = activeApi;
      const config = await activeApi.discover();
      if (!config.ok || config.protocolVersion !== 7)
        throw new Error(
          "本地 Agent 协议不兼容，请使用项目提供的 canvas-agent。",
        );
      if (!isCurrent(version)) return;
      patch({ protocolVersion: config.protocolVersion });
      const hello = await awaitHelloHandshake(
        endpoint,
        activeApi,
        version,
        queuedEvents,
      );
      if (!isCurrent(version)) return;
      const remote = hello.conversation;
      const saved = resolveSavedThreadId(newConversation, remote);
      patch({ conversation: remote ?? null });
      const initializeProject = verifyRemoteOwnership(
        newConversation,
        saved,
        hello,
      );
      await activeApi.postState(bridge?.getSnapshot() ?? null);
      if (!isCurrent(version)) return;
      await activeApi.activate();
      if (!isCurrent(version)) return;
      await syncMcpTools(activeApi, version);
      if (!isCurrent(version)) return;
      const thread = await openOrResumeConversationThread(
        activeApi,
        version,
        newConversation,
        initializeProject,
        saved,
        hello,
      );
      if (!thread || !isCurrent(version)) return;
      await finalizeConnectedSession(
        activeApi,
        version,
        saved,
        hello,
        thread,
        queuedEvents,
        ready,
      );
    } catch (error) {
      if (version === epoch) fail(error);
    } finally {
      if (isCurrent(version)) {
        initializing = false;
        patch({ preparing: false });
      }
    }
  }
  async function refreshUsage(): Promise<void> {
    if (!api || state.status !== "connected") return;
    const version = epoch;
    try {
      const payload = await api.usage();
      if (!isCurrent(version)) return;
      const usage = parseAgentUsage(payload);
      patch({
        usage,
        usageError: usage.length ? null : "当前账号未返回额度信息",
        usageCheckedAt: Date.now(),
      });
    } catch {
      if (isCurrent(version))
        patch({ usageError: "暂时无法读取 Codex 额度；已有数据可能过期" });
    }
  }
  function validateSendPreconditions(
    text: string,
    signal?: AbortSignal,
  ): string | undefined {
    const blocked = getExecutionBlockReason();
    if (blocked) {
      disconnect();
      return blocked;
    }
    if (turnFreezing.isFrozen())
      return "会话当前已暂停，请点击继续按钮恢复执行。";
    if (signal?.aborted) return "发送已取消";
    if (toolReceiptError) return toolReceiptError;
    if (!text.trim() || state.status !== "connected" || !api)
      return "请先连接 Codex 主 Agent。";
    if (currentProject() !== projectId) {
      disconnect();
      return "项目已切换，请重新连接。";
    }
    if (state.sending) return "Codex 正在运行，请稍候。";
    const conversation = state.conversation;
    if (!conversation?.threadId) return "对话尚未就绪";
    if (!["ready", "warning"].includes(conversation.status))
      return "当前会话尚未就绪，请等待或重新连接。";
    return undefined;
  }
  function resolveTurnAllowlist(
    explicitAllowlist?: string[],
  ): readonly string[] | undefined {
    const allowed =
      explicitAllowlist !== undefined
        ? explicitAllowlist
        : bridge?.getModelAllowlist?.();
    if (allowed === undefined) return undefined;
    return Array.isArray(allowed) &&
      allowed.every((model) => typeof model === "string")
      ? [...allowed]
      : [];
  }
  function assertTurnActive(version: number, signal: AbortSignal): void {
    if (!isCurrent(version) || signal.aborted) throw new Error("发送已取消");
  }
  function handleSendTurnError(
    error: unknown,
    version: number,
    turnController: AbortController,
  ): { ok: false; error: string } {
    if (isCurrent(version) && turnControl.controller === turnController) {
      if (
        error instanceof AgentApiError &&
        (error.response as AgentTurnResponse).state
      )
        handle({
          kind: "conversation",
          conversation: (error.response as AgentTurnResponse).state!,
        });
      patch({
        sending: false,
        error: errorText(error),
        activity: "发送未确认，请查看会话后重试",
      });
    }
    return { ok: false, error: errorText(error) };
  }
  async function sendMessage(
    text: string,
    input?: {
      selection?: ModelSelection;
      outputCount?: number;
      model?: string;
      effort?: AgentReasoningEffort | "";
      canvasSource?: { nodeId: string; kind: "image" | "text" };
      attachments?: AgentDraftAttachment[];
      signal?: AbortSignal;
      validate?: () => string | undefined;
      /** Internal turns such as memory extraction must not learn from themselves. */
      memoryMode?: "normal" | "none";
      /** Temporary chat does not ingest or inject durable memory. */
      isTemporary?: boolean;
      /** Model allowlist constraint enforced at execution time. */
      modelAllowlist?: string[];
    },
  ): Promise<{ ok: boolean; error?: string; messageId?: string }> {
    const preconditionError = validateSendPreconditions(text, input?.signal);
    if (preconditionError) return { ok: false, error: preconditionError };
    const conversation = state.conversation!;
    const memoryScope = currentChatScope();
    const creativeMode = input?.isTemporary
      ? "fresh_creative"
      : (bridge?.getCreativeMode?.() ?? "smart");
    const selectedAttachments = (input?.attachments ?? []).map((item) => ({
      ...item,
    }));
    let compiled: ReturnType<typeof compileStructuredPrompt>;
    try {
      compiled = compileStructuredPrompt({
        prompt: text.trim(),
        attachments: selectedAttachments,
      });
    } catch (error) {
      return { ok: false, error: errorText(error) };
    }
    let userInstruction = compiled.preamble
      ? `${compiled.preamble}\n\n【用户创作指令】：\n${compiled.cleanPrompt || "按各参考素材与要求执行生成"}`
      : compiled.cleanPrompt || text.trim();
    try {
      if (input?.selection)
        userInstruction = codexGenerationPrompt(
          userInstruction,
          input.selection,
          input.outputCount,
        );
    } catch (error) {
      return { ok: false, error: errorText(error) };
    }
    const version = epoch;
    const activeApi = api!;
    turnModelAllowlist = resolveTurnAllowlist(input?.modelAllowlist);
    const messageId = crypto.randomUUID();
    const messageText =
      compiled.cleanPrompt +
      (selectedAttachments.length
        ? "\n\n参考图片：" +
          selectedAttachments.map((item) => item.name).join("、")
        : "");
    const turnController = turnControl.openLocalTurn();
    const signal = turnController.signal;
    const abort = () => turnController.abort();
    const memory =
      input?.memoryMode !== "none" &&
      creativeMode !== "fresh_creative" &&
      memoryService.isEnabled()
        ? {
            text: text.trim(),
            projectId: memoryScope?.projectId,
            mutationVersion: memoryService.getMutationVersion(),
          }
        : undefined;
    input?.signal?.addEventListener("abort", abort, { once: true });
    message({
      id: messageId,
      clientMessageId: messageId,
      role: "user",
      text: messageText,
      threadId: conversation.threadId,
    });
    patch({
      sending: true,
      error: null,
      activity: "发送中…",
      lastTurnReceipt: undefined,
    });
    turnFreezing.onTurnStart();
    try {
      if (bridge?.saveAgentMessages) await persistMessages();
      const attachments = await (
        options.prepareAttachments ?? prepareAgentAttachments
      )(selectedAttachments, { signal });
      assertTurnActive(version, signal);
      const snapshot = bridge?.getSnapshot();
      const canvasReferences = selectedAttachments
        .filter((item) => item.canvasNodeId)
        .map((item) => {
          if (!snapshot?.nodes.some((node) => node.id === item.canvasNodeId))
            throw new Error("引用的画布节点已删除，请重新选择图片。");
          return {
            nodeId: item.canvasNodeId!,
            label: "参考图片",
            title: item.name,
            kind: "image" as const,
          };
        });
      await refreshUsage();
      assertTurnActive(version, signal);
      if (!state.usageError && isAgentQuotaExhausted(state.usage))
        throw new Error("Codex 额度已用完，请等待重置。");
      await activeApi.activate();
      assertTurnActive(version, signal);
      await activeApi.postState(bridge?.getSnapshot() ?? null);
      assertTurnActive(version, signal);
      const memoryInjection =
        input?.memoryMode === "none" || creativeMode !== "smart"
          ? ""
          : await memoryService.buildInjection(text.trim(), {
              projectId: memoryScope?.projectId,
              sessionId: memoryScope
                ? JSON.stringify([memoryScope.projectId, memoryScope.chatId])
                : undefined,
            });
      assertTurnActive(version, signal);
      if (bridge?.guardCreativeInstruction && input?.memoryMode !== "none") {
        userInstruction = await bridge.guardCreativeInstruction(
          creativeMode,
          userInstruction,
          text.trim(),
          selectedAttachments.flatMap((item) =>
            item.assetId ? [item.assetId] : [],
          ),
          messageId,
        );
        assertTurnActive(version, signal);
      }
      const requestedModel = input?.selection
        ? codexReasoningModel(input.selection)
        : (input?.model ?? readAgentModel());
      const validationError = input?.validate?.();
      if (validationError) throw new Error(validationError);
      const referenceError = agentAnswerabilityError(
        bridge?.getSnapshot(),
        text,
        [
          ...selectedAttachments.map((item) => item.canvasNodeId),
          input?.canvasSource?.nodeId,
        ],
      );
      if (referenceError) throw new Error(referenceError);
      const model = resolveCodexModel(state.models, requestedModel);
      pendingTurn = {
        clientMessageId: messageId,
        threadId: conversation.threadId,
        model,
        externalSignal: input?.signal,
        memory,
      };
      const response = await activeApi.postTurn({
        prompt:
          KK_INSTRUCTIONS +
          (memoryInjection
            ? "\n\n" +
              sanitizeExternalContextPayload("memory", memoryInjection)
                .cleanText +
              "\n"
            : "") +
          "\n用户指令：\n" +
          userInstruction +
          (canvasReferences.length
            ? "\n附图对应画布节点：" + JSON.stringify(canvasReferences)
            : ""),
        messageText,
        messageId,
        clientId,
        threadId: conversation.threadId,
        conversationId: conversation.conversationId,
        expectedRevision: conversation.revision,
        permissionMode: readPermissionMode(),
        model,
        effort: input?.effort ?? readAgentEffort(),
        attachments,
        messageMetadata: buildTurnMessageMetadata(
          projectId,
          input?.canvasSource,
          canvasReferences,
        ),
      });
      if (!isCurrent(version))
        return { ok: false, error: "连接已变更，请重连确认执行结果。" };
      if (signal.aborted && turnControl.controller === turnController)
        await activeApi.interrupt(conversation.threadId);
      if (response.state)
        handle({ kind: "conversation", conversation: response.state });
      return { ok: true, messageId };
    } catch (error) {
      if (pendingTurn?.clientMessageId === messageId) pendingTurn = undefined;
      return handleSendTurnError(error, version, turnController);
    } finally {
      input?.signal?.removeEventListener("abort", abort);
    }
  }
  async function interrupt(): Promise<{ ok: boolean; error?: string }> {
    const version = epoch;
    turnControl.controller.abort();
    if (!api) return { ok: false, error: "Agent 未连接" };
    try {
      await api.interrupt(state.conversation?.threadId);
      if (!isCurrent(version))
        return { ok: false, error: "连接已变更，请检查当前任务状态。" };
      if (state.sending) patch({ activity: "已请求停止，等待执行结果…" });
      return { ok: true };
    } catch (error) {
      if (isCurrent(version)) patch({ error: errorText(error) });
      return { ok: false, error: errorText(error) };
    }
  }
  async function generateFromCanvas(input: {
    nodeId: string;
    prompt: string;
    model: string;
    count: number;
    kind: "image" | "text";
    attachments?: AgentDraftAttachment[];
    signal?: AbortSignal;
    validate?: () => string | undefined;
  }): Promise<string | undefined> {
    if (turnFreezing.isFrozen())
      return "会话当前已暂停，请点击继续按钮恢复执行。";
    if (input.signal?.aborted) return "发送已取消";
    if (state.sending) return "Codex 正在执行另一项任务，请等待完成。";
    if (!Number.isInteger(input.count) || input.count < 1 || input.count > 4)
      return "Codex 卡片入口每次支持 1 至 4 份，请调整数量。";
    if (state.status !== "connected")
      return "请先在对话面板连接 Codex；不会改用 API。";
    patch({ canvasNodeId: input.nodeId });
    const instruction =
      input.kind === "image"
        ? input.attachments?.length
          ? "使用所附原件作为参考图调用内置 imagegen/image_generation，按用户要求编辑或生成图片，不要只描述图片。"
          : ""
        : `直接写出文案，然后通过 canvas_apply_ops 新建文本节点并将最终文案写入 metadata.text，与来源节点 ${input.nodeId} 连线。不调用 run_generation 或外部 API。`;
    const version = epoch;
    const pending = sendMessage(
      `${instruction}\n来源节点：${input.nodeId}\n用户提示词：${input.prompt}`,
      {
        selection: {
          source: "codex",
          model: input.kind === "image" ? "" : input.model,
          kind: input.kind,
        },
        outputCount: input.count,
        canvasSource: { nodeId: input.nodeId, kind: input.kind },
        attachments: input.attachments,
        signal: input.signal,
        validate: input.validate,
      },
    );
    const requestController = turnControl.controller;
    const result = await pending;
    if (!result.ok) {
      if (isCurrent(version) && requestController === turnControl.controller)
        patch({ canvasNodeId: undefined });
      return result.error;
    }
    return undefined;
  }
  async function resolveApproval(
    decision: AgentApprovalDecision,
  ): Promise<{ ok: boolean; error?: string }> {
    const blocked = getExecutionBlockReason();
    if (blocked) {
      syncProject();
      return { ok: false, error: blocked };
    }
    if (!api || !state.pendingApproval)
      return { ok: false, error: "没有待处理的权限请求" };
    const version = epoch;
    const requestId = state.pendingApproval.requestId;
    try {
      const local = localApprovals.get(requestId);
      if (local) {
        local(
          decision !== "decline",
          decision === "decline" ? "declined" : "accepted",
        );
        return { ok: true };
      }
      await api.resolveApproval(requestId, decision);
      if (!isCurrent(version))
        return { ok: false, error: "连接已变更，请检查当前权限请求。" };
      completeApproval(requestId, decision);
      patch({ pendingApproval: approvals.values().next().value ?? null });
      return { ok: true };
    } catch (error) {
      if (isCurrent(version)) patch({ error: errorText(error) });
      return { ok: false, error: errorText(error) };
    }
  }
  return {
    subscribeAgentSignals: projection.subscribeAgentSignals,
    subscribeCanvasEvents: projection.subscribeCanvasEvents,
    getState: () => state,
    getExecutionBlockReason,
    subscribe: (listener: () => void) =>
      signalPipeline.subscribe(view, "agent.state", listener),
    connect: connectShared,
    getProjectId: currentProject,
    async pairInboundMcp(enabled: boolean) {
      const version = epoch;
      const workspace = bridge?.getSnapshot();
      if (
        !api ||
        state.status !== "connected" ||
        !workspace ||
        !isCurrent(version)
      )
        throw new Error("请先打开项目并连接本机 Codex Agent。");
      const activeApi = api;
      if (enabled) await activeApi.postState(workspace);
      if (!isCurrent(version)) throw new Error("工作区已切换，请重新授权。");
      const reply = await activeApi.pairInboundMcp(enabled);
      if (!isCurrent(version)) throw new Error("工作区已切换，请重新授权。");
      return reply;
    },
    refreshUsage,
    disconnect,
    sendMessage,
    async readRewindHistory() {
      if (
        !api ||
        state.sending ||
        state.pendingApproval ||
        !state.conversation?.threadId
      )
        throw new Error("Agent 未就绪或正在执行，暂不可回滚");
      const version = epoch;
      const history = await api.readThread(state.conversation.threadId);
      if (!isCurrent(version) || !history.rewindSupported)
        throw new Error(
          "当前线程不支持安全回滚，原历史已保留；请新建聊天后使用",
        );
      return history;
    },
    async revertConversation(beforeTurnId: string, expectedTurnIds: string[]) {
      if (
        !api ||
        state.sending ||
        state.pendingApproval ||
        !state.conversation?.threadId
      )
        throw new Error("Agent 正在执行，暂不可回滚");
      const version = epoch,
        threadId = state.conversation.threadId;
      const history = await api.revertThread(
        threadId,
        beforeTurnId,
        expectedTurnIds,
      );
      if (!isCurrent(version))
        throw new Error("聊天已切换，远端已回滚，请在原聊天核对结果");
      const retained = (history.messages ?? []).map((incoming) =>
        mergeRetainedMessage(
          state.messages.find(
            (old) =>
              old.id === incoming.id ||
              Boolean(
                incoming.clientMessageId &&
                incoming.clientMessageId === old.clientMessageId,
              ),
          ),
          incoming,
        ),
      );
      patch({
        messages: retained,
        conversation: history.conversation ?? state.conversation,
        activity: "历史已回滚",
      });
      const scope = currentChatScope();
      if (!scope)
        throw new Error("聊天身份已失效，远端历史已回滚，请重新打开原聊天");
      await bridge?.saveAgentMessages?.(retained, scope);
    },
    generateFromCanvas,
    interrupt,
    resolveApproval,
    pauseTurn: () => turnFreezing.pause(),
    resumeTurn: () => turnFreezing.resume(),
    isPaused: () => turnFreezing.isFrozen(),
    getFreezingState: () => turnFreezing.getState().state,
    turnFreezing,
    setBridge(next: AgentBridge | null) {
      unsubscribeStatusline?.();
      bridge = next;
      unsubscribeStatusline = next?.subscribeStatusline?.((payload) => {
        if (payload.scope && payload.scope !== currentScopeKey()) return;
        const labels = {
          thinking: "规划画布操作",
          blocked: "等待计划授权",
          tool_use: "执行画布操作",
          completed: "画布操作完成",
          failed: "画布操作未完成",
          idle: "就绪",
          working: "执行中",
          review: "审阅中",
        };
        patch({
          activity: `${labels[payload.state]} · ${payload.agent} · ${payload.step}/${payload.totalSteps} · ${payload.durationMs}ms`,
        });
      });
      syncProject();
    },
    syncProject,
    setPermissionMode(mode: AgentPermissionMode) {
      writePermissionMode(mode);
      patch({});
    },
    pushState() {
      if (api && state.status === "connected" && !getExecutionBlockReason()) {
        const version = epoch;
        void api.postState(bridge?.getSnapshot() ?? null).catch((error) => {
          if (isCurrent(version)) fail(error);
        });
      }
    },
    setCredentials(endpoint: string, token: string) {
      const nextEndpoint = endpoint.trim();
      const nextToken = token.trim();
      if (state.endpoint !== nextEndpoint || state.token !== nextToken) {
        disconnect();
        patch({ endpoint: nextEndpoint, token: nextToken });
      }
      storage.setItem("canvas-agent-url", nextEndpoint);
      storage.removeItem("canvas-agent-token");
    },
    clientId,
  };
}
export type AgentConnection = ReturnType<typeof createAgentConnection>;
export const agentConnection = createAgentConnection();
