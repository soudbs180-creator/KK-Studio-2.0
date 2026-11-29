export interface AgentSignalScope {
  readonly projectId: string;
  readonly chatId: string | null;
  readonly epoch: string;
}

type ScopeClosed = { kind: "scope_closed"; scope: AgentSignalScope };

export type AgentWorkOrigin = {
  readonly scope: AgentSignalScope;
  readonly threadId: string;
  readonly turnId?: string;
};
export type AgentSignalPhase = "started" | "updated" | "completed";
export type AgentCheckpointState =
  "pending" | "accepted" | "declined" | "cancelled";
export type AgentBranchStatus =
  "running" | "completed" | "failed" | "interrupted" | "unknown";

export type AgentInternalSignal =
  | ScopeClosed
  | (AgentWorkOrigin &
      (
        | { kind: "content"; itemId: string; media: "text" | "image" }
        | {
            kind: "activity";
            itemId: string;
            activity: string;
            phase: AgentSignalPhase;
            status: AgentBranchStatus;
          }
        | { kind: "checkpoint"; requestId: string; state: AgentCheckpointState }
        | { kind: "turn"; status: AgentBranchStatus }
        | { kind: "usage"; totalTokens: number }
      ));

export type AgentCanvasEvent =
  | ScopeClosed
  | (AgentWorkOrigin &
      (
        | {
            kind: "content";
            itemId: string;
            content:
              | { kind: "text"; text: string; truncated?: true }
              | { kind: "image"; nodeId: string };
          }
        | {
            kind: "branch";
            cardId: string;
            parentId?: string;
            label: string;
            phase: AgentSignalPhase;
            status: AgentBranchStatus;
          }
        | {
            kind: "checkpoint";
            requestId: string;
            label: string;
            state: AgentCheckpointState;
          }
      ));
