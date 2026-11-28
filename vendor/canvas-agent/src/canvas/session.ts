import crypto from "node:crypto";
import { z } from "zod";
import type { ServerResponse } from "node:http";

import type { AgentAttachment } from "../agent/types.js";
import { logger } from "../utils/logger.js";
import { configToolNames, isConfigToolName, parseConfigToolInput, safeConfigToolResult } from "../config/tools.js";
import { buildCanvasToolRequest, fitAttachmentNodeSize } from "./operations.js";
import { mutationFields, type ToolName } from "./schemas.js";
import { assertConfigPayloadSafe } from "../config/tools.js";
import { PluginToolCatalog } from "../server/mcpPluginProjection.js";
import { compactCanvasState, compactNode, isToolName, nextCanvasX, parseToolInput } from "./tools.js";
import type { CanvasSnapshot } from "./types.js";
import { parseChatScope, sameChat, sameScope, type ChatScope } from "./chat-scope.js";

import { parseToolProfile, profileAllows, type ToolProfile } from "../server/toolProfiles.js";

type PendingRequest = { name: string; projected?: boolean; clientId: string; scope?: ChatScope; threadId?: string; turnId?: string; resolve: (value: unknown) => void; reject: (error: Error) => void };
type ToolTarget = { clientId: string; scope?: ChatScope; state: CanvasSnapshot | null; threadId?: string; turnId?: string };
type TurnAttachment = { clientId: string; scope?: ChatScope; id: string; name: string; type: string; size: number; width: number; height: number; dataUrl: string };
type ReplayEvent = { type: string; payload: Record<string, unknown> };
export type CodexState = { busy: boolean; threadId: string; turnId: string };
export type McpStartupState = "starting" | "ready" | "failed" | "cancelled";
export type ConversationState = {
    scope?: ChatScope;
    revision: number;
    conversationId: string;
    threadId: string;
    status: "idle" | "preparing" | "ready" | "warning" | "running" | "failed";
    mcpStatuses: Record<string, { status: McpStartupState; error?: string | null; failureReason?: string | null }>;
    sourceClientId?: string;
    error?: string;
};
type McpInventoryItem = { name: string; authStatus?: string };
export const AGENT_PROTOCOL_VERSION = 7;
const planMutation = z.object({ ...mutationFields, expectedRevision: mutationFields.expectedRevision.nullable() }).passthrough();
const planWrites = new Set(["plan_patch_stage", "plan_update_stage_state", "plan_replan"]);

export class ToolConflict extends Error {}

export const sessionReadTools = ["canvas_get_state", "canvas_get_selection", "canvas_export_snapshot"] as const;

export const SITE_TOOLS = new Set<ToolName>([
    ...configToolNames,
    "canvas_create_reverse_prompt_flow",
    "canvas_get_result",
    "generation_get_status",
]);

/** 管理网页画布连接、状态、附件和工具请求。 */
export class CanvasSession {
    readonly projectedTools = new PluginToolCatalog();

    pluginCatalogSnapshot() {
        this.projectedTools.select(this.targetClientId);
        return this.projectedTools.snapshot();
    }

    updatePluginCatalog(clientId: string, body: unknown, scope: unknown) {
        this.assertClientScope(clientId, scope);
        const value = body as { revision?: unknown; tools?: unknown };
        this.projectedTools.set(clientId, { revision: value?.revision, tools: value?.tools });
        this.projectedTools.select(this.targetClientId);
    }

    private clients = new Map<string, ServerResponse>();
    private clientScopes = new Map<string, ChatScope>();
    private clientBindings = new Map<string, string>();
    private clientFocusOrder = new Map<string, number>();
    private pending = new Map<string, PendingRequest>();
    private mutations = new Map<string, { digest: string; receipt: Promise<unknown> }>();
    private pendingApprovals = new Map<string, Record<string, unknown>>();
    private canvasStates = new Map<string, CanvasSnapshot>();
    private turnAttachments = new Map<string, Map<string, TurnAttachment>>();
    private toolGrants = new Map<string, { token: string; profile: ToolProfile }>();
    private inboundPairings = new Map<string, {token: string; scope: ChatScope; expiresAt: number}>();
    private codexReplayEvents = new Map<string, ReplayEvent>();
    private codexReplayActiveItems = new Set<string>();
    private codexMutationBusy = false;
    private activeClientId = "";
    private boundClientId = "";
    private boundScope?: ChatScope;
    private boundAllowedTools?: ReadonlySet<string>;
    private boundCanvas?: CanvasSnapshot;
    private threadScopes = new Map<string, ChatScope>();
    private focusSequence = 0;
    private codexState: CodexState = { busy: false, threadId: "", turnId: "" };
    private conversationState: ConversationState;
    private conversationInventoryComplete = false;
    private preparedConversationThreadId = "";

    constructor(activeThreadId = "", owners: Record<string, ChatScope> = {}, private readonly saveOwners?: (owners: Record<string, ChatScope>) => void) {
        for (const [threadId, scope] of Object.entries(owners)) {
            if (!/^[A-Za-z0-9_-]{1,160}$/.test(threadId)) throw new Error("线程归属回执无效，原件已保留。");
            this.threadScopes.set(threadId, parseChatScope(scope));
        }
        this.conversationState = {
            scope: this.threadScopes.get(activeThreadId),
            revision: 1,
            conversationId: activeThreadId || crypto.randomUUID(),
            threadId: activeThreadId,
            status: activeThreadId ? "ready" : "idle",
            mcpStatuses: {},
        };
    }

    /** 获取当前目标网页的画布状态。 */
    private get canvasState() {
        if (this.boundScope) return this.boundCanvas || null;
        return this.clients.has(this.targetClientId) ? this.canvasStates.get(this.targetClientId) || null : null;
    }

    /** 获取当前 turn 绑定或最近激活的网页客户端。 */
    private get targetClientId() {
        return this.boundClientId || this.activeClientId;
    }

    /** 返回 Canvas Agent 当前连接状态。 */
    health() {
        return { ok: true, protocolVersion: AGENT_PROTOCOL_VERSION, hasCanvas: Boolean(this.canvasState), clients: this.clients.size, codexBusy: this.codexState.busy, conversation: this.conversationStateSnapshot };
    }

    /** 返回 Codex 是否正在执行任务。 */
    get codexBusy() {
        return this.codexState.busy;
    }

    get codexThreadId() {
        return this.codexState.threadId;
    }

    /** Return a copy that callers can restore after a temporary Codex operation. */
    get codexStateSnapshot(): CodexState {
        return { ...this.codexState };
    }

    /** 返回站点级对话的权威快照。 */
    get conversationStateSnapshot(): ConversationState {
        return { ...this.conversationState, mcpStatuses: { ...this.conversationState.mcpStatuses } };
    }

    /** 原子开始一次新建或恢复对话流程。 */
    beginConversation(options: { threadId?: string; conversationId?: string; sourceClientId?: string; scope?: ChatScope } = {}) {
        this.conversationInventoryComplete = false;
        this.preparedConversationThreadId = "";
        return this.updateConversation({
            conversationId: options.conversationId || options.threadId || crypto.randomUUID(),
            threadId: options.threadId || "",
            status: "preparing",
            mcpStatuses: {},
            sourceClientId: options.sourceClientId,
            scope: options.scope ?? (options.threadId ? this.threadScopes.get(options.threadId) : undefined),
            error: undefined,
        });
    }

    /** 记录预热阶段单个 MCP 服务的启动状态。 */
    updateConversationMcp(name: string, status: McpStartupState, error?: string | null, failureReason?: string | null) {
        if (!name || this.conversationState.status !== "preparing") return this.conversationStateSnapshot;
        const snapshot = this.updateConversation({
            mcpStatuses: { ...this.conversationState.mcpStatuses, [name]: { status, error, failureReason } },
        });
        return this.conversationInventoryComplete && this.preparedConversationThreadId
            ? this.completeConversationPreparation(this.preparedConversationThreadId)
            : snapshot;
    }

    /** 用 app-server 的完整 MCP 清单补齐未发送逐项通知的服务。 */
    completeConversationMcpInventory(services: McpInventoryItem[]) {
        if (this.conversationState.status !== "preparing") return this.conversationStateSnapshot;
        const mcpStatuses = { ...this.conversationState.mcpStatuses };
        services.filter((item) => item.name).forEach((item) => {
            const current = mcpStatuses[item.name];
            if (current?.status === "failed" || current?.status === "cancelled") return;
            mcpStatuses[item.name] = item.authStatus === "notLoggedIn"
                ? { status: "failed", error: "MCP 服务未登录", failureReason: "reauthenticationRequired" }
                : { status: "ready" };
        });
        this.conversationInventoryComplete = true;
        return this.updateConversation({ mcpStatuses });
    }

    /** MCP 清单读取结束后提交线程和最终可发送状态。 */
    completeConversationPreparation(threadId: string) {
        this.preparedConversationThreadId = threadId;
        const statuses = this.conversationState.mcpStatuses;
        const hasPending = !this.conversationInventoryComplete || Object.values(statuses).some((item) => item.status === "starting");
        const requiredFailure = statuses["infinite-canvas"]?.status !== "ready";
        const hasFailure = Object.values(statuses).some((item) => item.status === "failed" || item.status === "cancelled");
        const requiredFailureDetail = statuses["infinite-canvas"]?.error;
        return this.updateConversation({
            threadId,
            status: hasPending ? "preparing" : requiredFailure ? "failed" : hasFailure ? "warning" : "ready",
            error: requiredFailure ? `Infinite Canvas MCP 初始化失败${requiredFailureDetail ? `：${requiredFailureDetail}` : ""}` : undefined,
        });
    }

    /** 将创建线程或读取 MCP 清单的失败保存为不可发送状态。 */
    failConversationPreparation(error: string) {
        this.conversationInventoryComplete = false;
        this.preparedConversationThreadId = "";
        return this.updateConversation({ status: "failed", error });
    }

    /** 切换到无需重新预热的既有状态，例如删除当前对话后的空状态。 */
    activateConversation(threadId: string, sourceClientId?: string) {
        this.conversationInventoryComplete = false;
        this.preparedConversationThreadId = "";
        return this.updateConversation({
            conversationId: threadId || crypto.randomUUID(),
            threadId,
            status: threadId ? "ready" : "idle",
            mcpStatuses: {},
            sourceClientId,
            error: undefined,
        });
    }

    markConversationRunning(threadId: string) {
        if (!threadId || threadId !== this.conversationState.threadId || !["ready", "warning"].includes(this.conversationState.status)) return this.conversationStateSnapshot;
        return this.updateConversation({ status: "running" });
    }

    finishConversationRun(threadId: string) {
        if (!threadId || threadId !== this.conversationState.threadId) return this.conversationStateSnapshot;
        const hasFailure = Object.values(this.conversationState.mcpStatuses).some((item) => item.status === "failed" || item.status === "cancelled");
        return this.updateConversation({ status: hasFailure ? "warning" : "ready" });
    }

    /** 判断网页客户端是否仍连接到当前 Agent。 */
    hasClient(clientId: string) {
        return this.clients.has(clientId);
    }

    assertClientBinding(clientId: string, binding: unknown) {
        const registered = this.clientBindings.get(clientId);
        if (registered && registered !== binding) throw new Error("客户端连接授权已失效。");
    }

    assertClientScope(clientId: string, scope: unknown) {
        const parsed = parseChatScope(scope);
        if (!this.clients.has(clientId) || !sameScope(this.canvasStates.get(clientId)?.scope, parsed) || (this.clientScopes.has(clientId) && !sameScope(this.clientScopes.get(clientId), parsed))) throw new Error("聊天或连接已切换，请重新连接。");
        return parsed;
    }

    claimThread(clientId: string, scope: unknown, threadId: string) {
        const parsed = this.assertClientScope(clientId, scope);
        this.recordThreadScope(parsed, threadId);
    }

    recordThreadScope(scope: ChatScope, threadId: string) {
        const parsed = parseChatScope(scope);
        if (!/^[A-Za-z0-9_-]{1,160}$/.test(threadId)) throw new Error("Agent 线程身份无效。");
        const owner = this.threadScopes.get(threadId);
        if (owner && !sameChat(owner, parsed)) throw new Error("线程属于其他聊天，未接管。");
        if (sameScope(owner, parsed)) return;
        const next = new Map(this.threadScopes).set(threadId, parsed);
        this.saveOwners?.(Object.fromEntries(next));
        this.threadScopes = next;
    }

    assertThreadScope(clientId: string, scope: unknown, threadId: string) {
        const parsed = this.assertClientScope(clientId, scope);
        const owner = this.threadScopes.get(threadId);
        if (!owner || !sameChat(owner, parsed)) throw new Error("线程不属于当前聊天，未读取或执行。");
        return parsed;
    }

    assertTurnScope(clientId: string, scope: unknown) {
        const parsed = this.assertClientScope(clientId, scope);
        if (this.boundScope && (clientId !== this.boundClientId || !sameScope(this.boundScope, parsed))) throw new Error("运行中的 turn 属于其他聊天或连接。");
        return parsed;
    }

    /** 读取指定网页上报的画布，避免提炼时受最近焦点或其他标签页影响。 */
    canvasStateForClient(clientId: string) {
        return this.clients.has(clientId) ? this.canvasStates.get(clientId) || null : null;
    }

    /** 原子取得 Codex 写操作权限，避免多个网页并发切换或修改会话。 */
    beginCodexMutation() {
        if (this.codexState.busy || this.codexMutationBusy) return false;
        this.codexMutationBusy = true;
        return true;
    }

    /** 释放 Codex 写操作权限。 */
    endCodexMutation() {
        this.codexMutationBusy = false;
    }

    /** 返回当前 Codex turn 的线程、turn 和发起网页。 */
    get codexEventScope() {
        return {
            ...(this.boundScope ? { scope: this.boundScope } : {}),
            threadId: this.codexState.threadId,
            turnId: this.codexState.busy ? this.codexState.turnId : "",
            sourceClientId: this.codexState.busy ? this.boundClientId : "",
        };
    }

    /** 返回刷新后仍需展示的 Codex 权限请求。 */
    get codexPendingApprovals() {
        return [...this.pendingApprovals.values()];
    }

    /** 跟踪需要跨页面重连恢复的 Codex 权限请求。 */
    trackCodexEvent(type: string, payload: Record<string, unknown>) {
        const requestId = String(payload.requestId || "");
        if (type === "codex_approval" && requestId) this.pendingApprovals.set(requestId, payload);
        if (type === "codex_approval_resolved" && requestId) this.pendingApprovals.delete(requestId);
        if (type === "agent_error") this.pendingApprovals.clear();
    }

    /** 更新并广播 Codex 运行状态；静默后台活动可保留上一 turn 的断线重放。 */
    setCodexState(patch: Partial<CodexState>, options: { preserveReplay?: boolean } = {}) {
        const next = { ...this.codexState, ...patch };
        const threadChanged = next.threadId !== this.codexState.threadId;
        const turnChanged = Boolean(this.codexState.turnId && next.turnId && next.turnId !== this.codexState.turnId);
        const nextTurnStarted = !this.codexState.busy && next.busy;
        if (!options.preserveReplay && (threadChanged || turnChanged || nextTurnStarted)) {
            this.codexReplayEvents.clear();
            this.codexReplayActiveItems.clear();
        }
        if (!next.busy) {
            if (this.boundClientId && !this.clients.has(this.boundClientId)) this.boundClientId = "";
        }
        if (next.busy === this.codexState.busy && next.threadId === this.codexState.threadId && next.turnId === this.codexState.turnId) return;
        this.codexState = next;
        logger.debug("Codex state changed", this.codexState);
        this.emitAll("codex_state", this.codexState);
    }

    startCodexTurn(threadId: string, turnId: string) {
        this.setCodexState({ busy: true, threadId, turnId });
        // onTurn also runs when Codex returns a turn without sending its start notification.
        if (threadId && turnId) this.emitThread("agent_event", threadId, { type: "turn.started", turnId });
    }

    /** 权威历史已覆盖指定 turn 后，清理其断线重放事件。 */
    acknowledgeCodexHistory(threadId: string, turnIds: string[]) {
        const acknowledged = new Set(turnIds.filter(Boolean));
        if (!threadId || !acknowledged.size) return;
        this.codexReplayEvents.forEach((event, key) => {
            const eventThreadId = String(event.payload.threadId || event.payload.thread_id || "");
            const eventTurnId = String(event.payload.turnId || event.payload.turn_id || "");
            if (eventThreadId === threadId && acknowledged.has(eventTurnId)) {
                this.codexReplayEvents.delete(key);
                this.codexReplayActiveItems.delete(key);
            }
        });
    }

    /** 建立网页与 Canvas Agent 之间的 SSE 连接。 */
    openEvents(url: URL, res: ServerResponse, activeThreadId = "", binding?: string) {
        const clientId = url.searchParams.get("clientId") || crypto.randomUUID();
        const statusOnly = url.searchParams.get("role") === "status";
        const rawScope = url.searchParams.get("scope");
        const scope = !statusOnly && rawScope ? parseChatScope(JSON.parse(rawScope)) : undefined;
        const toolToken = scope ? crypto.randomUUID() : undefined;
        const profile = parseToolProfile(url.searchParams.get("toolProfile"));
        if (this.clients.has(clientId) && !statusOnly && (!scope || sameScope(this.clientScopes.get(clientId), scope))) {
            throw new Error("连接已存在，请使用新的连接 epoch。");
        }
        if (scope) {
            this.assertClientBinding(clientId, binding);
            if (binding !== undefined) {
                if (!/^[a-f0-9-]{36}$/i.test(binding)) throw new Error("客户端连接授权无效。");
                if (!this.clientBindings.has(clientId) && this.clientBindings.size >= 4096) throw new Error("连接授权已达容量。");
                this.clientBindings.set(clientId, binding);
            }
        }
        logger.info("SSE client connected", { clientId, statusOnly });
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
        if (!statusOnly) {
            this.inboundPairings.delete(clientId);
            if (scope) this.clientScopes.set(clientId, scope);
            if (toolToken) this.toolGrants.set(clientId, { token: toolToken, profile });
            this.canvasStates.delete(clientId);
            this.projectedTools.remove(clientId);
            this.clients.set(clientId, res);
            if (!this.clientFocusOrder.has(clientId)) this.clientFocusOrder.set(clientId, 0);
            if (!this.activeClientId) {
                this.activeClientId = clientId;
                this.clientFocusOrder.set(clientId, ++this.focusSequence);
            }
        }
        sendEvent(res, "hello", { ok: true, protocolVersion: AGENT_PROTOCOL_VERSION, clientId, ...(toolToken ? { toolToken, toolProfile: profile } : {}), workspace: { activeThreadId }, conversation: this.conversationStateSnapshot, codex: this.codexState, pendingApprovals: this.codexPendingApprovals });
        if (!statusOnly && activeThreadId && this.codexState.threadId === activeThreadId) this.codexReplayEvents.forEach((event) => sendEvent(res, event.type, event.payload));
        const timer = setInterval(() => sendEvent(res, "ping", { time: Date.now() }), 15000);
        res.on("close", () => {
            clearInterval(timer);
            logger.info("SSE client disconnected", { clientId, statusOnly });
            if (statusOnly || this.clients.get(clientId) !== res) return;
            this.clients.delete(clientId);
            this.projectedTools.remove(clientId);
            this.clientScopes.delete(clientId);
            this.toolGrants.delete(clientId);
            this.inboundPairings.delete(clientId);
            if (this.boundClientId !== clientId) this.clearTurnAttachments(clientId);
            this.clientFocusOrder.delete(clientId);
            this.canvasStates.delete(clientId);
            this.pending.forEach((item, requestId) => {
                if (item.clientId !== clientId) return;
                this.pending.delete(requestId);
                item.reject(new Error("请求页面已断开"));
            });
            if (this.activeClientId === clientId) this.activeClientId = [...this.clients.keys()].sort((a, b) => (this.clientFocusOrder.get(b) || 0) - (this.clientFocusOrder.get(a) || 0))[0] || "";
            this.projectedTools.select(this.targetClientId);
        });
    }

    private updateConversation(patch: Partial<Omit<ConversationState, "revision">>) {
        this.conversationState = { ...this.conversationState, ...patch, revision: this.conversationState.revision + 1 };
        const snapshot = this.conversationStateSnapshot;
        this.emitAll("conversation_changed", snapshot);
        return snapshot;
    }

    /** 保存指定网页上报的最新画布快照。 */
    updateState(body: unknown, clientId?: string) {
        const targetClientId = clientId || this.activeClientId;
        if (!targetClientId || !this.clients.has(targetClientId)) return;
        const state = { ...((body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<string, unknown>), clientId: targetClientId } as CanvasSnapshot;
        if (state.scope) {
            state.scope = parseChatScope(state.scope);
            const connectedScope = this.clientScopes.get(targetClientId);
            if (connectedScope && !sameScope(connectedScope, state.scope)) throw new Error("聊天 scope 与连接不一致。");
            if (state.projectId !== state.scope.projectId) throw new Error("画布与聊天身份不一致。");
        }
        const previous = this.canvasStates.get(targetClientId);
        if (sameScope(previous?.scope, state.scope) && previous?.revision !== undefined) {
            if (typeof state.revision !== "number" || state.revision < previous.revision) return;
        }
        const previousOwner = state.threadId ? this.threadScopes.get(state.threadId) : undefined;
        if (state.scope && state.threadId) this.recordThreadScope(state.scope, state.threadId);
        this.canvasStates.set(targetClientId, state);
        this.restoreTurnConnection(targetClientId, state, previousOwner);
        logger.debug("Canvas state updated", { clientId: targetClientId, nodes: state.nodes?.length || 0, connections: state.connections?.length || 0 });
    }

    /** Restore only a proven running turn's transport; its canvas and accepted writes stay frozen. */
    private restoreTurnConnection(clientId: string, state: CanvasSnapshot, owner?: ChatScope) {
        const previous = this.boundScope;
        const scope = state.scope;
        if (!previous || !scope || sameScope(previous, scope) || !this.codexState.busy || clientId !== this.boundClientId || !state.threadId || state.threadId !== this.codexState.threadId || !owner || !sameChat(owner, previous) || !sameChat(previous, scope) || !sameScope(this.clientScopes.get(clientId), scope)) return;
        this.boundScope = scope;
        this.pending.forEach((request, requestId) => {
            if (request.clientId !== clientId || !sameScope(request.scope, previous)) return;
            this.pending.delete(requestId);
            request.reject(new Error("旧连接工具的执行结果未确认，未重放；请先核对原操作状态。"));
        });
        this.turnAttachments.get(clientId)?.forEach(attachment => {
            if (sameScope(attachment.scope, previous)) attachment.scope = scope;
        });
        this.pendingApprovals.forEach((approval, requestId) => {
            if (String(approval.threadId || approval.thread_id || "") !== state.threadId || (approval.turnId && approval.turnId !== this.codexState.turnId)) return;
            const restored = { ...approval, scope };
            this.pendingApprovals.set(requestId, restored);
            sendEvent(this.clients.get(clientId)!, "codex_approval", restored);
        });
        this.codexReplayEvents.forEach((event, key) => {
            if (!sameScope(event.payload.scope as ChatScope | undefined, previous)) return;
            const restored = { ...event, payload: { ...event.payload, scope } };
            this.codexReplayEvents.set(key, restored);
            sendEvent(this.clients.get(clientId)!, restored.type, restored.payload);
        });
        if (this.conversationState.threadId === state.threadId) this.updateConversation({ scope });
    }

    /** 将指定网页设为最近激活的工具目标。 */
    activateClient(clientId: string) {
        if (!this.clients.has(clientId)) throw new Error("当前网页未连接");
        this.activeClientId = clientId;
        this.clientFocusOrder.set(clientId, ++this.focusSequence);
        this.projectedTools.select(this.targetClientId);
        logger.debug("Canvas client activated", { clientId });
    }

    /** 将当前 Agent turn 固定绑定到指定网页。 */
    bindClient(clientId: string, scope?: ChatScope, allowedTools?: ReadonlySet<string>) {
        if (!this.clients.has(clientId)) throw new Error("当前网页未连接");
        if (scope) {
            this.boundScope = this.assertClientScope(clientId, scope);
            this.boundCanvas = structuredClone(this.canvasStates.get(clientId));
        }
        this.boundAllowedTools = allowedTools;
        this.boundClientId = clientId;
        this.projectedTools.select(this.targetClientId);
        logger.debug("Canvas client bound to turn", { clientId });
    }

    /** 解除当前 Agent turn 的网页绑定。 */
    releaseClient(clientId: string) {
        if (this.boundClientId === clientId) {
            this.boundClientId = "";
            this.boundAllowedTools = undefined;
            this.boundScope = undefined;
            this.boundCanvas = undefined;
        }
        this.projectedTools.select(this.targetClientId);
        logger.debug("Canvas client released from turn", { clientId });
    }

    /** 保存当前 turn 可用的图片附件并返回安全引用。 */
    setTurnAttachments(clientId: string, attachments: AgentAttachment[]) {
        const byId = new Map<string, TurnAttachment>();
        this.turnAttachments.set(clientId, byId);
        return attachments.flatMap((item, index) => {
            if (!item.dataUrl?.startsWith("data:image/")) return [];
            const id = item.id?.trim() || `attachment-${crypto.randomUUID()}`;
            const attachment: TurnAttachment = {
                clientId,
                scope: this.boundClientId === clientId ? this.boundScope : this.canvasStates.get(clientId)?.scope,
                id,
                name: item.name?.trim() || `图片 ${index + 1}`,
                type: item.type?.startsWith("image/") ? item.type : item.dataUrl.match(/^data:([^;]+)/)?.[1] || "image/png",
                size: positiveNumber(item.size, 0),
                width: positiveNumber(item.width, 1024),
                height: positiveNumber(item.height, 1024),
                dataUrl: item.dataUrl,
            };
            byId.set(id, attachment);
            return [{ id, name: attachment.name, type: attachment.type, size: attachment.size, width: attachment.width, height: attachment.height }];
        });
    }

    /** 清理指定网页或全部 turn 附件。 */
    clearTurnAttachments(clientId: string) {
        this.turnAttachments.delete(clientId);
    }

    /** 获取属于指定网页 turn 的图片附件。 */
    getTurnAttachment(clientId: string, attachmentId: string, scope?: ChatScope) {
        const attachment = this.turnAttachments.get(clientId)?.get(attachmentId);
        if (!attachment) throw new Error(`找不到本轮图片附件：${attachmentId}，或图片附件不属于当前 turn 的发起标签页`);
        if (attachment.scope && !sameScope(attachment.scope, scope)) throw new Error("图片附件属于其他聊天或连接。");
        return attachment;
    }

    /** 接收网页返回的工具调用结果。 */
    resolveResult(clientId: string, body: { requestId?: string; scope?: ChatScope; threadId?: string; turnId?: string; error?: string; result?: unknown }) {
        const item = body.requestId ? this.pending.get(body.requestId) : null;
        if (!item || !body.requestId || item.clientId !== clientId) return false;
        if (item.scope && (!sameScope(item.scope, body.scope) || !sameScope(this.canvasStates.get(clientId)?.scope, item.scope))) return false;
        if (item.scope && (item.threadId !== body.threadId || item.turnId !== body.turnId)) return false;
        this.pending.delete(body.requestId);
        if (item.projected) {
            try {
                const code = recordValue(body.result).code;
                if (planWrites.has(item.name) && (body.error === "ERR_NODE_LOCKED" || body.error === "ERR_REV_CONFLICT" || code === "ERR_REV_CONFLICT"))
                    item.reject(new ToolConflict(body.error ?? String(code)));
                else if (body.error) item.reject(new Error("MCP_ACTION_FAILED"));
                else { assertConfigPayloadSafe(body.result); item.resolve(body.result); }
            } catch { item.reject(new Error("MCP_INVALID_RESULT")); }
            return true;
        }
        if (isConfigToolName(item.name)) {
            logger.debug("Config tool result received", { name: item.name, clientId, requestId: body.requestId, failed: Boolean(body.error) });
            try {
                if (body.error) item.reject(new Error("CONFIG_HOST_FAILED"));
                else item.resolve(safeConfigToolResult(item.name, body.result));
            } catch { item.reject(new Error("CONFIG_INVALID_RESULT")); }
            return true;
        }
        logger.debug("Canvas tool result received", { clientId, requestId: body.requestId, failed: Boolean(body.error) });
        if (body.error === "ERR_REV_CONFLICT" || body.error === "ERR_NODE_LOCKED") item.reject(new ToolConflict(body.error));
        else if (body.error) item.reject(new Error(body.error));
        else item.resolve(body.result);
        return true;
    }

    /** 向全部已连接网页广播事件。 */
    emitAll(type: string, payload: unknown) {
        this.clients.forEach((client) => sendEvent(client, type, payload));
    }

    /** 向全部网页广播带线程归属的事件。 */
    emitThread(type: string, threadId: string, payload: Record<string, unknown> = {}) {
        const scope = this.boundScope && threadId === this.codexState.threadId ? this.boundScope : this.threadScopes.get(threadId);
        const data: Record<string, unknown> = { ...payload, threadId, ...(scope ? { scope } : {}) };
        const replayKey = codexReplayKey(type, data);
        const eventTurnId = String(data.turnId || data.turn_id || "");
        const currentScope = threadId === this.codexState.threadId && (!this.codexState.turnId || !eventTurnId || eventTurnId === this.codexState.turnId);
        if (this.codexState.busy && currentScope && replayKey) {
            const item = recordValue(data.item);
            const eventType = String(data.type || "");
            if (type === "agent_event" && item.id && (eventType === "item.started" || eventType === "item.updated")) this.codexReplayActiveItems.add(replayKey);
            if (type === "agent_event" && item.id && eventType === "item.completed") this.codexReplayActiveItems.delete(replayKey);
            if (type === "agent_event" && (eventType === "turn.completed" || eventType === "error")) this.clearReplayActiveTurn(threadId, eventTurnId);
            const replayData = this.replaySnapshot(replayKey, data);
            this.codexReplayEvents.set(replayKey, { type, payload: { ...replayData, replayed: true } });
            while (this.codexReplayEvents.size > 240) {
                const evictable = [...this.codexReplayEvents.keys()].find((key) => !this.codexReplayActiveItems.has(key));
                if (!evictable) break;
                this.codexReplayEvents.delete(evictable);
            }
        }
        this.emitAll(type, data);
    }

    /** 为断线重连保存完整的最新文本快照，实时连接仍只接收增量。 */
    private replaySnapshot(replayKey: string, data: Record<string, unknown>) {
        if (data.type !== "item.updated" && data.type !== "item.completed") return data;
        const item = recordValue(data.item);
        if (!item.id) return data;
        const previous = recordValue(recordValue(this.codexReplayEvents.get(replayKey)?.payload).item);
        const delta = String(item.delta || "");
        if (!delta) return data;
        const previousText = String(previous.text || "");
        const { delta: _delta, ...snapshotItem } = item;
        return { ...data, item: { ...previous, ...snapshotItem, text: `${previousText}${delta}` } };
    }

    private clearReplayActiveTurn(threadId: string, turnId: string) {
        const prefix = `item:${turnId}:`;
        this.codexReplayActiveItems.forEach((key) => {
            if (key.startsWith(prefix)) this.codexReplayActiveItems.delete(key);
        });
        if (!turnId) return;
        this.codexReplayActiveItems.forEach((key) => {
            const event = this.codexReplayEvents.get(key);
            const eventThreadId = String(event?.payload.threadId || event?.payload.thread_id || "");
            const eventTurnId = String(event?.payload.turnId || event?.payload.turn_id || "");
            if (eventThreadId === threadId && eventTurnId === turnId) this.codexReplayActiveItems.delete(key);
        });
    }

    pairInboundMcp(clientId: string, rawScope: unknown, binding: unknown, enabled: boolean) {
        if (!this.clientBindings.has(clientId) || !this.clientScopes.has(clientId)) throw new Error("需要桌面工作区的绑定连接。");
        this.assertClientBinding(clientId, binding);
        const scope = this.assertClientScope(clientId, rawScope);
        if (enabled && !Array.isArray(this.canvasStates.get(clientId)?.nodes)) throw new Error("请先打开项目画布。");
        this.inboundPairings.delete(clientId);
        if (!enabled) return null;
        const pairing = { token: crypto.randomUUID(), scope, expiresAt: Date.now() + 10 * 60_000 };
        this.inboundPairings.set(clientId, pairing);
        return { token: pairing.token, expiresAt: pairing.expiresAt };
    }

    assertInboundMcp(token: string) {
        for (const [clientId, pairing] of this.inboundPairings) {
            if (pairing.expiresAt <= Date.now()) this.inboundPairings.delete(clientId);
            else if (pairing.token === token) return { clientId, scope: this.assertClientScope(clientId, pairing.scope), token };
        }
        for (const [clientId, grant] of this.toolGrants) {
            if (grant.profile === "inspect" && grant.token === token) {
                const { scope } = this.assertExternalTools(clientId, this.clientScopes.get(clientId), token);
                return { clientId, scope, token };
            }
        }
        throw new Error("入站 MCP 的只读授权无效。");
    }

    assertExternalTools(clientId: string, scope: unknown, token: unknown) {
        const pairing = this.inboundPairings.get(clientId);
        if (pairing && pairing.token === token && pairing.expiresAt > Date.now() && sameScope(pairing.scope, parseChatScope(scope))) {
            return { scope: this.assertClientScope(clientId, scope), profile: "inspect" as const };
        }
        const grant = this.toolGrants.get(clientId);
        if (!grant || grant.token !== token) throw new Error("工具连接授权缺失或已失效。");
        return { scope: this.assertClientScope(clientId, scope), profile: grant.profile };
    }

    assertToolProfile(profile: ToolProfile, name: unknown, clientId = this.targetClientId) {
        if (!profileAllows(profile, name, this.projectedTools.has(name, clientId))) throw new Error("工具不在当前会话的 Tool Profile 中。");
    }

    callScopedTool(clientId: string, scope: ChatScope, name: unknown, input: unknown) {
        return this.scopedCall(name, input, {
            clientId, scope: this.assertClientScope(clientId, scope),
            state: this.canvasStates.get(clientId) ?? null,
        });
    }

    assertTurnTool(name: unknown) {
        if (!this.boundScope || !this.codexBusy) throw new Error("没有已绑定的 Agent turn。");
        if (this.boundAllowedTools && (typeof name !== "string" || !this.boundAllowedTools.has(name)))
            throw new Error("工具不在本轮 Skill 的 allowed-tools 中。");
        return this.assertClientScope(this.boundClientId, this.boundScope);
    }

    callTurnTool(name: unknown, input: unknown) {
        const scope = this.assertTurnTool(name);
        return this.scopedCall(name, input, {
            clientId: this.boundClientId,
            scope,
            state: this.canvasStates.get(this.boundClientId) ?? null,
            threadId: this.codexState.threadId,
            turnId: this.codexState.turnId,
        });
    }

    private scopedCall(name: unknown, raw: unknown, target: ToolTarget) {
        const scope = target.scope!;
        const isCanvas = name === "canvas_apply_ops";
        if (!isCanvas && !(typeof name === "string" && planWrites.has(name))) return this.callTool(name, raw, target);
        const input = isCanvas ? parseToolInput(name, raw) as z.infer<typeof planMutation> : planMutation.parse(raw);
        const key = JSON.stringify([target.clientId, scope.projectId, scope.chatId, scope.epoch, input.idempotencyKey]);
        const digest = crypto.createHash("sha256").update(JSON.stringify([name, input], (_key, value) =>
            value && typeof value === "object" && !Array.isArray(value)
                ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
                : value,
        )).digest("hex");
        const previous = this.mutations.get(key);
        if (previous) {
            if (previous.digest !== digest)
                throw new ToolConflict("ERR_IDEMPOTENCY_CONFLICT");
            return previous.receipt;
        }
        if (isCanvas && target.state?.revision !== input.expectedRevision)
            throw new ToolConflict("ERR_REV_CONFLICT");
        if (this.mutations.size >= 4096) throw new Error("工具幂等回执已达本次服务上限。");
        const receipt = this.callTool(name, input, target);
        this.mutations.set(key, { digest, receipt });
        return receipt;
    }

    /** Resolve one target before parsing, reading or dispatching. */
    async callTool(name: unknown, rawInput: unknown, target: ToolTarget = {
        clientId: this.targetClientId,
        state: this.canvasState,
        scope: this.boundScope ?? this.canvasStates.get(this.targetClientId)?.scope,
        threadId: this.codexState.threadId,
        turnId: this.codexState.turnId,
    }) {
        if (this.projectedTools.has(name, target.clientId)) {
            const input = this.projectedTools.parseInput(name, rawInput, target.clientId);
            return await this.requestCanvasTool(target, name, input, true);
        }
        if (!isToolName(name)) throw new Error(`未知工具：${String(name)}`);
        const configInput = isConfigToolName(name) ? parseConfigToolInput(name, rawInput) : undefined;
        logger.info("MCP tool called", { name, targetClientId: target.clientId });
        const input = configInput ?? parseToolInput(name, rawInput) as Record<string, unknown>;
        if (SITE_TOOLS.has(name)) {
            if (!this.clients.size) throw new Error("当前没有已连接网页");
            return await this.requestCanvasTool(target, name, input);
        }
        const readTool = sessionReadTools.includes(name as (typeof sessionReadTools)[number]);
        if (readTool && (!this.clients.has(target.clientId) || !target.state)) throw new Error("当前没有已连接画布");
        if (name === "canvas_get_state" || name === "canvas_export_snapshot") return compactCanvasState(target.state);
        if (name === "canvas_get_selection") {
            const ids = new Set(target.state?.selectedNodeIds || []);
            return { nodes: (target.state?.nodes || []).filter((node) => ids.has(node.id)).map(compactNode) };
        }
        if (name === "canvas_create_attachment_nodes") return await this.createAttachmentNodes(target, input as { attachmentIds: string[]; x?: number; y?: number; gap?: number; direction?: "row" | "column" });
        if (!this.clients.size) throw new Error("当前没有已连接画布");
        const request = buildCanvasToolRequest(name, input, target.state);
        return await this.requestCanvasTool(target, request.name, request.input);
    }

    /** 将当前 turn 的附件转换为画布图片节点。 */
    private async createAttachmentNodes(target: ToolTarget, input: { attachmentIds: string[]; x?: number; y?: number; gap?: number; direction?: "row" | "column" }) {
        const { clientId, scope, state } = target;
        if (!this.clients.has(clientId)) throw new Error("当前没有已连接画布");
        const attachments = input.attachmentIds.map((id) => this.getTurnAttachment(clientId, id, scope));
        const x = Number(input.x ?? nextCanvasX(state));
        const y = Number(input.y ?? 0);
        const gap = Number(input.gap ?? 40);
        const direction = input.direction || "row";
        let offset = 0;
        const nodes = attachments.map((attachment) => {
            const size = fitAttachmentNodeSize(attachment.width, attachment.height);
            const node = {
                id: `image-${crypto.randomUUID()}`,
                attachmentId: attachment.id,
                title: attachment.name,
                position: { x: direction === "row" ? x + offset : x, y: direction === "column" ? y + offset : y },
                width: size.width,
                height: size.height,
            };
            offset += (direction === "row" ? size.width : size.height) + gap;
            return node;
        });
        await this.requestCanvasTool(target, "canvas_create_attachment_nodes", { nodes });
        return { nodes: nodes.map(({ id, attachmentId, title }) => ({ id, attachmentId, title })) };
    }

    /** 向目标网页发送工具请求并等待调用结果。 */
    private async requestCanvasTool(target: ToolTarget, name: string, input: Record<string, unknown>, projected = false) {
        const requestId = crypto.randomUUID();
        const { clientId, scope } = target;
        const client = this.clients.get(clientId);
        if (!client) throw new Error("当前没有已连接画布");
        if (scope) this.assertClientScope(clientId, scope);
        const turn = scope ? { threadId: target.threadId, turnId: target.turnId } : {};
        sendEvent(client, "tool_call", { requestId, name, input, ...turn, ...(scope ? { scope } : {}) });
        logger.debug("Canvas tool request sent", { requestId, name, clientId });
        return await new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                this.pending.delete(requestId);
                logger.warn("Canvas tool request timed out", { requestId, name, clientId });
                reject(new Error("画布操作超时"));
            }, 30000);
            this.pending.set(requestId, { name, projected, clientId, scope, ...turn, resolve: (value) => (clearTimeout(timer), resolve(value)), reject: (error) => (clearTimeout(timer), reject(error)) });
        });
    }
}

/** 为运行中 turn 的可重放事件生成稳定键。 */
function codexReplayKey(type: string, payload: Record<string, unknown>) {
    const turnId = String(payload.turnId || payload.turn_id || "");
    if (type === "chat_message") {
        const message = recordValue(payload.message);
        const clientMessageId = String(message.clientMessageId || "");
        if (clientMessageId) return `chat:${clientMessageId}`;
        const messageId = String(message.itemId || message.id || "");
        return messageId ? `chat:${turnId}:${messageId}` : "";
    }
    if (type === "agent_error") return `error:${turnId}`;
    if (type !== "agent_event") return "";
    const item = recordValue(payload.item);
    if (item.id) return `item:${turnId}:${String(item.id)}`;
    const eventType = String(payload.type || "");
    if (eventType === "plan.updated") return `plan:${turnId}`;
    if (eventType === "usage.updated") return `usage:${turnId}`;
    if (eventType === "turn.completed" || eventType === "error") return `${eventType}:${turnId}`;
    return "";
}

function recordValue(value: unknown) {
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

/** 向 SSE 连接写入一个事件。 */
function sendEvent(res: ServerResponse, type: string, payload: unknown) {
    res.write(`event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`);
}
/** 将未知数值转换为正数，否则使用默认值。 */
function positiveNumber(value: unknown, fallback: number) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : fallback;
}
