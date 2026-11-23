import {
  containsCredentialText,
  signalPipeline,
  type AgentBranchStatus,
  type AgentCanvasEvent,
  type AgentCheckpointState,
  type AgentInternalSignal,
  type AgentSignalScope,
  type AgentWorkOrigin,
} from "../../../packages/creation-contracts/index.ts";
import { sanitizeSignalText } from "../../domain/signalSecurity.ts";
import { agentActivityMessage, agentActivityState } from "./agentEvents.ts";
import type { AgentApprovalRequest, AgentEvent } from "./agentTypes.ts";

export type AgentWorkEvent =
  | Extract<AgentEvent, { kind: "activity" | "message" | "token_usage" }>
  | {
      kind: "image";
      threadId: string;
      turnId?: string;
      nodeId: string;
      itemId: string;
    }
  | {
      kind: "turn";
      threadId?: string;
      turnId?: string;
      status: AgentBranchStatus;
    }
  | {
      kind: "checkpoint";
      threadId?: string;
      turnId?: string;
      requestId: string;
      state: AgentCheckpointState;
    };
type Projection = { internal: AgentInternalSignal; canvas?: AgentCanvasEvent };

export function checkpointSignal(
  approval: AgentApprovalRequest,
  state: AgentCheckpointState,
): AgentWorkEvent {
  return {
    kind: "checkpoint",
    threadId: approval.threadId,
    turnId: approval.turnId,
    requestId: approval.requestId,
    state,
  };
}

export function checkpointOutcome(decision: string): AgentCheckpointState {
  if (decision === "accept" || decision === "acceptForSession")
    return "accepted";
  return decision === "decline" ? "declined" : "cancelled";
}

export function finishedTurnSignal(
  event: Extract<AgentEvent, { kind: "terminal" }>,
  error: string | null,
): AgentWorkEvent | undefined {
  if (!event.turnId) return;
  const status = ["interrupted", "cancelled", "canceled"].includes(event.status)
    ? "interrupted"
    : error || event.status === "failed"
      ? "failed"
      : event.status === "completed"
        ? "completed"
        : "unknown";
  return {
    kind: "turn",
    threadId: event.threadId,
    turnId: event.turnId,
    status,
  };
}

type ValidId = (value: unknown) => value is string;

function projectText(
  item: Extract<AgentEvent, { kind: "message" }>["item"],
  origin: AgentWorkOrigin,
  validId: ValidId,
  secrets: readonly string[],
): Projection | undefined {
  const itemId = item.itemId ?? item.id;
  const phase = (item.detail as { phase?: string } | undefined)?.phase;
  if (
    item.role !== "assistant" ||
    (phase && phase !== "completed") ||
    !validId(itemId) ||
    typeof item.text !== "string" ||
    !item.text
  )
    return;
  // Publish complete text so credentials split across SSE deltas are scanned together.
  const scrubbed = sanitizeSignalText(item.text, secrets);
  const text = containsCredentialText(scrubbed) ? "[已隐藏敏感内容]" : scrubbed;
  return {
    internal: { ...origin, kind: "content", itemId, media: "text" },
    canvas: {
      ...origin,
      kind: "content",
      itemId,
      content: {
        kind: "text",
        text: text.slice(0, 12_000),
        ...(text.length > 12_000 && { truncated: true }),
      },
    },
  };
}

function projectActivity(
  event: Extract<AgentEvent, { kind: "activity" }>,
  origin: AgentWorkOrigin,
  validId: ValidId,
): Projection | undefined {
  const { itemType, phase, item } = event;
  if (!validId(item.id)) return;
  const message = agentActivityMessage(event, origin.threadId);
  const { tone } = agentActivityState(message);
  const status =
    tone === "failure"
      ? "failed"
      : tone === "interrupted"
        ? "interrupted"
        : tone === "success"
          ? "completed"
          : tone === "running"
            ? "running"
            : "unknown";
  return {
    internal: {
      ...origin,
      kind: "activity",
      itemId: item.id,
      activity: itemType,
      phase,
      status,
    },
    canvas: {
      ...origin,
      kind: "branch",
      cardId: `activity:${item.id}`,
      parentId: origin.turnId && `turn:${origin.turnId}`,
      label: message.title ?? "Agent 活动",
      phase,
      status,
    },
  };
}

export function projectAgentSignal(
  event: AgentWorkEvent,
  scope: AgentSignalScope,
  activeThreadId: string | undefined,
  secrets: readonly string[],
): Projection | undefined {
  const validId = (value: unknown): value is string =>
    typeof value === "string" &&
    /^[-\w:.]{1,256}$/.test(value) &&
    sanitizeSignalText(value, secrets) === value;
  const threadId =
    (event.kind === "message" ? event.item.threadId : event.threadId) ||
    activeThreadId;
  const turnId = event.kind === "message" ? event.item.turnId : event.turnId;
  if (!validId(threadId) || (turnId !== undefined && !validId(turnId))) return;
  const origin = { scope: { ...scope }, threadId, turnId };
  if (event.kind === "message")
    return projectText(event.item, origin, validId, secrets);
  if (event.kind === "image") {
    if (!validId(event.itemId) || !validId(event.nodeId)) return;
    return {
      internal: {
        ...origin,
        kind: "content",
        itemId: event.itemId,
        media: "image",
      },
      canvas: {
        ...origin,
        kind: "content",
        itemId: event.itemId,
        content: { kind: "image", nodeId: event.nodeId },
      },
    };
  }
  if (event.kind === "activity") return projectActivity(event, origin, validId);
  if (event.kind === "checkpoint") {
    const { requestId, state } = event;
    if (!validId(requestId)) return;
    return {
      internal: { ...origin, kind: "checkpoint", requestId, state },
      canvas: {
        ...origin,
        kind: "checkpoint",
        requestId,
        state,
        label: requestId.startsWith("kk-plan-")
          ? "执行画布计划"
          : "Codex 权限审批",
      },
    };
  }
  if (event.kind === "turn") {
    const { status } = event;
    return {
      internal: { ...origin, kind: "turn", status },
      ...(turnId && {
        canvas: {
          ...origin,
          kind: "branch",
          cardId: `turn:${turnId}`,
          label: "Agent 执行",
          phase: status === "running" ? "started" : "completed",
          status,
        },
      }),
    };
  }
  return {
    internal: {
      ...origin,
      kind: "usage",
      totalTokens: event.usage.totalTokens,
    },
  };
}

export function createAgentSignalProjection() {
  const outlet = {};
  function publish(projection: Projection, isCurrent?: () => boolean) {
    queueMicrotask(() => {
      void signalPipeline.publish(
        outlet,
        "agent",
        projection.internal,
        isCurrent,
      );
      if (projection.canvas)
        void signalPipeline.publish(
          outlet,
          "canvas",
          projection.canvas,
          isCurrent,
        );
    });
  }
  return {
    publish,
    closeScope(scope: AgentSignalScope) {
      const event = { kind: "scope_closed", scope: { ...scope } } as const;
      publish({ internal: event, canvas: event });
    },
    subscribeAgentSignals(
      sink: (event: AgentInternalSignal) => void | Promise<void>,
    ) {
      return signalPipeline.subscribe<AgentInternalSignal>(
        outlet,
        "agent",
        (event) => sink(structuredClone(event)),
      );
    },
    subscribeCanvasEvents(
      sink: (event: AgentCanvasEvent) => void | Promise<void>,
    ) {
      return signalPipeline.subscribe<AgentCanvasEvent>(
        outlet,
        "canvas",
        (event) => sink(structuredClone(event)),
      );
    },
  };
}
