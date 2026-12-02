import type { AgentApi } from "./agentApi.ts";
import type { AgentEvent } from "./agentTypes.ts";

export function createAgentTurnControl() {
  let controller = new AbortController();
  let activeTurnId: string | undefined;
  let settled = false;
  const seen = new Set<string>();
  function owns(turnId?: string) {
    if (!turnId) return true;
    return activeTurnId ? activeTurnId === turnId : !seen.has(turnId);
  }
  return {
    get controller() {
      return controller;
    },
    get settled() {
      return settled;
    },
    reset() {
      seen.clear();
      activeTurnId = undefined;
      settled = false;
      controller = new AbortController();
    },
    openLocalTurn() {
      activeTurnId = undefined;
      settled = false;
      controller = new AbortController();
      return controller;
    },
    start(turnId: string, local: boolean): "local" | "background" | undefined {
      if (
        !turnId ||
        seen.has(turnId) ||
        (activeTurnId && !controller.signal.aborted)
      )
        return;
      if (!local) {
        controller.abort();
        controller = new AbortController();
      }
      activeTurnId = turnId;
      settled = false;
      seen.add(turnId);
      return local ? "local" : "background";
    },
    owns,
    acceptsTool(turnId?: string) {
      return !turnId || (!controller.signal.aborted && owns(turnId));
    },
    finish(turnId?: string) {
      if (turnId) seen.add(turnId);
      settled = true;
      controller.abort();
    },
  };
}
export function restoreRunningTurn(
  runningTurn: Extract<AgentEvent, { kind: "hello" }>["runningTurn"],
  threadId: string,
  apply: (event: AgentEvent) => void,
): void {
  if (runningTurn?.threadId === threadId)
    apply({ kind: "turn_started", ...runningTurn });
}

export function rejectTurnTool(
  event: Extract<AgentEvent, { kind: "tool_call" }>,
  api: AgentApi,
  handled: Map<string, Promise<void>>,
  error: string,
): boolean {
  if (handled.has(event.requestId)) return false;
  const receipt = api
    .postToolResult({
      requestId: event.requestId,
      threadId: event.threadId,
      turnId: event.turnId,
      error,
    })
    .then(() => undefined)
    .catch(() => undefined);
  handled.set(event.requestId, receipt);
  return true;
}
