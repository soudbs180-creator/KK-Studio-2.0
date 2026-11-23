import { z } from "zod";
import { assertConfigPayloadSafe } from "../../../domain/configTools.ts";
import { sanitizeSignalText } from "../../../domain/signalSecurity.ts";
import type {
  DispatchCandidate,
  DispatchRequest,
  Dispatcher,
  TeamMode,
} from "../../agent-dispatch/index.ts";
import type { SubagentTurnHandler } from "./subagentSandbox.ts";

const key = z.string().regex(/^[-\w]{1,64}$/);
export function isTeamTextSafe(text: string): boolean {
  if (sanitizeSignalText(text) !== text) return false;
  try {
    assertConfigPayloadSafe({
      text,
      urls: text.match(/https?:\/\/[^\s<>"']+/gi) ?? [],
    });
    return true;
  } catch {
    return false;
  }
}
export const teamAssetRef = z.string().regex(/^asset-[0-9a-f]{24}$/);
const taskSchema = z.strictObject({
  id: key,
  role: key,
  capability: z.string().regex(/^[-\w.]{1,100}$/),
  goal: z.string().trim().min(1).max(3000),
  workerId: z
    .string()
    .regex(/^[-\w:.]{1,120}$/)
    .optional(),
  dependsOn: z.array(key).max(24).default([]),
  assetRefs: z.array(teamAssetRef).max(24).default([]),
});

export const teamPlanInputSchema = z.strictObject({
  mode: z.enum(["supervisor", "pipeline", "swarm"]),
  supervisorId: key,
  maxRounds: z.int().min(1).max(8),
  tasks: z.array(taskSchema).min(1).max(24),
});
const planSchema = teamPlanInputSchema.transform((plan, ctx) => {
  const seen = new Set<string>();
  const pending = new Map(plan.tasks.map((task) => [task.id, task]));
  const tasks: z.output<typeof taskSchema>[] = [];
  const invalid = (message: string) => {
    ctx.addIssue({ code: "custom", path: ["tasks"], message });
    return z.NEVER;
  };
  if (pending.size !== plan.tasks.length)
    return invalid("协作工单 ID 必须唯一");
  while (pending.size) {
    const next = [...pending.values()].find((task) =>
      task.dependsOn.every((id) => seen.has(id)),
    );
    if (!next) return invalid("工单依赖包含循环或不存在的工单");
    tasks.push({ ...next, dependsOn: [...new Set(next.dependsOn)] });
    seen.add(next.id);
    pending.delete(next.id);
  }
  if (!isTeamTextSafe(JSON.stringify(plan)))
    return invalid("协作工单包含凭据信息");
  return { ...plan, tasks };
});

export type TeamPlan = z.input<typeof planSchema>;
export type TeamTask = z.output<typeof taskSchema>;
export const parseTeamPlan = (input: TeamPlan) => planSchema.parse(input);

export type TeamProposal = "accept" | "rework" | "reject";
export type TeamDecision = {
  round: number;
  supervisorId: string;
  proposal: TeamProposal;
  reviewedBy?: "human";
  outcome: TeamProposal | Exclude<TeamStop, "accepted" | "rejected">;
};
export type TeamTaskReceipt = {
  taskId: string;
  round: number;
  agentId?: string;
  status: "completed" | "partial" | "failed" | "interrupted";
  reason?:
    | "unavailable"
    | "budget_confirmation"
    | "dependency_failed"
    | "sensitive_output";
  assetRefs: readonly string[];
  output?: { text: string };
};
export type TeamStop =
  | "accepted"
  | "rejected"
  | "returned"
  | "takeover"
  | "round_limit"
  | "no_progress"
  | "interrupted"
  | "failed";

export type TeamReport = {
  runId: string;
  mode: Exclude<TeamMode, "solo">;
  stop: TeamStop;
  topology: readonly { taskId: string; dependsOn: readonly string[] }[];
  decisions: readonly TeamDecision[];
  results: readonly TeamTaskReceipt[];
};

export type TeamReview = Readonly<{
  runId: string;
  round: number;
  supervisorId: string;
  proposal: TeamProposal;
  results: readonly TeamTaskReceipt[];
}>;

export type TeamPorts = {
  authorize?(signal: AbortSignal): Promise<boolean>;
  dispatcher: Pick<Dispatcher, "selectNext">;
  // Billing policy belongs to the host. Team plans cannot convey confirmation.
  budgetFor(
    task: Readonly<TeamTask>,
  ): Pick<
    DispatchRequest,
    "budgetClass" | "budget" | "estimatedCost" | "excludeCandidateIds"
  > &
    Required<Pick<DispatchRequest, "budgetClass">>;
  bindWorker(
    candidate: Readonly<DispatchCandidate>,
    brief: Readonly<{
      taskId: string;
      round: number;
      assetRefs: readonly string[];
    }>,
    signal: AbortSignal,
  ): SubagentTurnHandler | undefined | Promise<SubagentTurnHandler | undefined>;
  isProjectAsset(ref: string): boolean;
  propose?(
    review: Omit<TeamReview, "proposal">,
    signal: AbortSignal,
  ): TeamProposal | Promise<TeamProposal>;
  review(
    review: TeamReview,
    signal: AbortSignal,
  ): Promise<"approve" | "return" | "takeover">;
};

export type TeamEvent =
  | {
      kind: "team";
      runId: string;
      mode: TeamReport["mode"];
      supervisorId: string;
      maxRounds: number;
      awaitingApproval?: boolean;
      stop?: TeamStop;
    }
  | {
      kind: "task";
      runId: string;
      taskId: string;
      round: number;
      dependsOn: readonly string[];
      agentId?: string;
      status: "queued" | "running" | TeamTaskReceipt["status"];
      reason?: TeamTaskReceipt["reason"];
      goal: string;
      role: string;
      workerId?: string;
      inputAssetRefs: readonly string[];
      output?: TeamTaskReceipt["output"];
      assetRefs?: TeamTaskReceipt["assetRefs"];
    }
  | {
      kind: "review";
      runId: string;
      round: number;
      supervisorId: string;
      proposal: TeamProposal;
      taskIds: readonly string[];
      outcome?: TeamDecision["outcome"];
    };
