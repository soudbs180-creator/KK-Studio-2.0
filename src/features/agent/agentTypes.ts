import type { AgentChatItem } from "../../../packages/creation-contracts/index.ts";
export type {
  AgentCanvasReference,
  AgentChatItem,
  AgentChatRole,
} from "../../../packages/creation-contracts/index.ts";
/**
 * 本地 Agent（canvas-agent）协议类型。
 *
 * 协议来源：vendor/canvas-agent（MIT，basketikun/infinite-canvas）。
 * 客户端侧对照上游 web/src/services/api/canvas-agent.ts、
 * web/src/lib/canvas/canvas-agent-ops.ts 与 web/src/stores/use-agent-store.ts 移植。
 */

/** 画布节点数据（Agent 视角的快照节点）。 */
export interface CanvasNodeData {
  id: string;
  type: string;
  title: string;
  position: { x: number; y: number };
  width: number;
  height: number;
  metadata: Record<string, unknown>;
}

export interface CanvasConnectionData {
  id: string;
  fromNodeId: string;
  toNodeId: string;
}

export interface CanvasViewportData {
  x: number;
  y: number;
  scale: number;
}

export type CanvasAgentOp =
  | {
      type: "canvas_operation";
      operation: import("../../domain/canvasOperations.ts").CanvasOperation;
    }
  | {
      type: "add_node";
      id?: string;
      nodeType?: string;
      title?: string;
      position?: { x: number; y: number };
      x?: number;
      y?: number;
      width?: number;
      height?: number;
      metadata?: Record<string, unknown>;
    }
  | {
      type: "update_node";
      id: string;
      patch?: Partial<CanvasNodeData>;
      metadata?: Record<string, unknown>;
    }
  | {
      type: "delete_node";
      id?: string;
      ids?: string[];
      nodeType?: string;
    }
  | {
      type: "delete_connections";
      id?: string;
      ids?: string[];
      all?: boolean;
    }
  | { type: "connect_nodes"; id?: string; fromNodeId: string; toNodeId: string }
  | {
      type: "set_viewport";
      viewport: CanvasViewportData | { x: number; y: number; k: number };
    }
  | { type: "select_nodes"; ids: string[] }
  | {
      type: "run_generation";
      nodeId: string;
      mode?: "text" | "image" | "video" | "audio";
      prompt?: string;
      model?: string;
    };

export interface CanvasAgentSnapshot {
  revision?: number;
  scope?: AgentExecutionScope;
  threadId?: string;
  projectId: string;
  title: string;
  nodes: CanvasNodeData[];
  connections: CanvasConnectionData[];
  selectedNodeIds: string[];
  viewport: CanvasViewportData;
}

/** null identifies an unchanged legacy project with no chat record. */
export interface ChatScope {
  projectId: string;
  chatId: string | null;
}

export interface AgentExecutionScope extends ChatScope {
  epoch: string;
}

export type AgentPermissionMode = "request" | "automatic" | "full";

export type AgentReasoningEffort =
  "minimal" | "low" | "medium" | "high" | "xhigh" | "max" | "ultra";

export type AgentApprovalDecision = "accept" | "acceptForSession" | "decline";

export interface AgentApprovalRequest {
  requestId: string;
  method: string;
  threadId?: string;
  turnId?: string;
  itemId?: string;
  reason?: string;
  command?: unknown;
  cwd?: string;
  permissions?: unknown;
}

/** 已有历史 detail 的实时活动补充；不另建任务或持久化契约。 */
export interface AgentActivityDetail {
  kind: string;
  phase?: "started" | "updated" | "completed";
  status?: string;
  itemType?: string;
  command?: string;
  cwd?: string;
  delta?: string;
  output?: string;
  exitCode?: number;
  success?: boolean;
  error?: string;
  turnStatus?: string;
  rows?: Array<{ label: string; value: string }>;
  files?: Array<{ path: string; action: string }>;
  foldback?: unknown;
}

export interface AgentActivityItem {
  id: string;
  text?: string;
  delta?: string;
  command?: string;
  cwd?: string;
  aggregatedOutput?: string;
  exitCode?: number;
  status?: string;
  success?: boolean;
  error?: string | { message?: string };
  summary?: unknown;
}

export interface AgentConversationState {
  scope?: AgentExecutionScope;
  revision: number;
  conversationId: string;
  threadId: string;
  status: "idle" | "preparing" | "ready" | "warning" | "running" | "failed";
  mcpStatuses: Record<
    string,
    {
      status: "starting" | "ready" | "failed" | "cancelled";
      error?: string | null;
      failureReason?: string | null;
    }
  >;
  sourceClientId?: string;
  error?: string;
}

export interface AgentTurnResponse {
  ok?: boolean;
  threadId?: string;
  conversationId?: string;
  revision?: number;
  error?: string;
  msg?: string;
  code?: string;
  state?: AgentConversationState;
}

export interface AgentConfigResponse {
  ok?: boolean;
  protocolVersion?: number;
  url?: string;
  token?: string;
  hasToken?: boolean;
}

export interface AgentModel {
  id: string;
  model: string;
  displayName: string;
  isDefault?: boolean;
  supportedReasoningEfforts?: Array<{ reasoningEffort: AgentReasoningEffort }>;
}

export interface AgentThreadResponse {
  rewindSupported?: boolean;
  turnIds?: string[];
  ok: boolean;
  conversation?: AgentConversationState;
  workspace?: { activeThreadId?: string };
  messages?: AgentChatItem[];
  settledTurnIds?: string[];
}

export interface AgentToolCallInput {
  ops?: CanvasAgentOp[];
  path?: string;
  [key: string]: unknown;
}

export interface AgentTurnInput {
  prompt: string;
  messageText: string;
  messageId: string;
  clientId: string;
  threadId?: string;
  conversationId?: string;
  expectedRevision?: number;
  permissionMode: AgentPermissionMode;
  model?: string;
  effort?: AgentReasoningEffort | "";
  skill?: { name: string; path: string };
  attachments?: Array<{
    id: string;
    name: string;
    type: string;
    size: number;
    width: number;
    height: number;
    dataUrl: string;
  }>;
  messageMetadata?: Record<string, unknown>;
}

/** Agent SSE 归一化信号，供会话策略应用。 */
export type AgentEvent =
  | {
      kind: "token_usage";
      threadId?: string;
      turnId?: string;
      usage: import("../../domain/tokenUsage.ts").TokenUsage;
    }
  | {
      kind: "hello";
      conversation?: AgentConversationState;
      activeThreadId?: string;
      busy: boolean;
      runningTurn?: { threadId: string; turnId: string };
      pendingApprovals: AgentApprovalRequest[];
    }
  | {
      kind: "turn_started";
      threadId?: string;
      turnId?: string;
    }
  | {
      kind: "terminal";
      status: string;
      fallback?: true;
      error?: string;
      threadId?: string;
      turnId?: string;
    }
  | {
      kind: "conversation";
      conversation: AgentConversationState;
    }
  | { kind: "message"; item: AgentChatItem }
  | {
      kind: "activity";
      threadId?: string;
      turnId?: string;
      itemType: string;
      phase: "started" | "updated" | "completed";
      item: AgentActivityItem;
    }
  | { kind: "approval"; approval: AgentApprovalRequest }
  | {
      kind: "approval_resolved";
      requestId: string;
      decision: string;
      threadId?: string;
      turnId?: string;
    }
  | {
      kind: "tool_call";
      threadId?: string;
      turnId?: string;
      requestId: string;
      name: string;
      input: Record<string, unknown>;
    }
  | { kind: "bootstrap"; type: string; threadId?: string; error?: string }
  | { kind: "workspace"; activeThreadId?: string }
  | { kind: "codex"; busy: boolean; threadId?: string; turnId?: string };

export const AGENT_PROTOCOL_VERSION = 7;
export const AGENT_DEFAULT_URL = "http://127.0.0.1:17371";
export const AGENT_CONNECT_TIMEOUT_MS = 60000;
