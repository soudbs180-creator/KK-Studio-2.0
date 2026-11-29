import { signalPipeline } from "../../../../packages/creation-contracts/index.ts";
import { runAgentLoop } from "../../../domain/agentLoop.ts";
import type { AgentCanvasView } from "../agentCanvasView.ts";
import type { DelegationPipeline } from "./delegationPipeline.ts";
import { subscribeTeamEvents, teamTakeover } from "./runDelegatedTeam.ts";
import { createTeamCanvasWriter } from "./teamCanvas.ts";
import {
  parseTeamPlan,
  type TeamPlan,
  type TeamPorts,
  type TeamProposal,
  type TeamReview,
} from "./teamContract.ts";

export type TeamWorkers = Pick<
  TeamPorts,
  "dispatcher" | "budgetFor" | "propose"
> & {
  bindWorker(
    ...args: [...Parameters<TeamPorts["bindWorker"]>, assertCurrent: () => void]
  ): ReturnType<TeamPorts["bindWorker"]>;
};
export type TeamApproval = Readonly<{
  runId: string;
  round?: number;
  proposal?: TeamProposal;
}>;
export type HeadlessTeamApproval = TeamApproval &
  Readonly<{
    plan: TeamPlan;
    review?: TeamReview;
  }>;
type Pending = { approval: TeamApproval; settle: (approved: boolean) => void };

export function createAgentCollaboration(options: {
  pipeline?: DelegationPipeline;
  getScope(): string | undefined;
  getBlockReason(): string | undefined;
  getView(): AgentCanvasView | null | undefined;
  isProjectAsset(ref: string): boolean;
  authorize?(
    approval: HeadlessTeamApproval,
    signal: AbortSignal,
  ): Promise<boolean>;
}) {
  const outlet = {};
  let active:
    | {
        scope: string;
        view: AgentCanvasView | null | undefined;
        controller: AbortController;
      }
    | undefined;
  let pending: Pending | undefined;
  const isCurrent = () =>
    active !== undefined &&
    options.getScope() === active.scope &&
    options.getView() === active.view;
  const publish = () => void signalPipeline.publish(outlet, "changed", null);
  return {
    runSolo: runAgentLoop,
    isRunning: isCurrent,
    pendingApproval: () => (isCurrent() ? pending?.approval : undefined),
    subscribe(listener: () => void) {
      return signalPipeline.subscribe(outlet, "changed", listener);
    },
    cancelStale() {
      if (active && (!isCurrent() || options.getBlockReason()))
        active.controller.abort();
    },
    decide(approval: TeamApproval, approved: boolean) {
      if (
        !isCurrent() ||
        active?.controller.signal.aborted ||
        options.getBlockReason() ||
        pending?.approval !== approval
      )
        return false;
      pending.settle(approved);
      return true;
    },
    takeOver() {
      if (!isCurrent()) return false;
      active?.controller.abort(teamTakeover);
      return true;
    },
    async runTeam(
      input: TeamPlan,
      workers: TeamWorkers,
      callerSignal?: AbortSignal,
      runId = crypto.randomUUID(),
    ) {
      if (active) throw new Error("已有团队运行，请先等待或接管");
      const plan = parseTeamPlan(input);
      const scope = options.getScope();
      const view = options.getView();
      if (
        !options.pipeline ||
        !scope ||
        (!view?.executeOperation && !options.authorize)
      )
        throw new Error("请先打开可写的项目画布");
      const controller = new AbortController();
      const signal = callerSignal
        ? AbortSignal.any([controller.signal, callerSignal])
        : controller.signal;
      const check = () => {
        signal.throwIfAborted();
        if (!isCurrent()) {
          controller.abort();
          signal.throwIfAborted();
        }
        const blocked = options.getBlockReason();
        if (blocked) throw new Error(blocked);
      };
      active = { scope, view, controller };
      const channel = {};
      const writer = createTeamCanvasWriter(() => view, isCurrent);
      const unsubscribe = view?.executeOperation
        ? subscribeTeamEvents(channel, writer.push)
        : () => {};
      publish();
      try {
        check();
        const report = await options.pipeline.runTeam(
          plan,
          {
            ...workers,
            isProjectAsset: (ref) => isCurrent() && options.isProjectAsset(ref),
            authorize: () => waitForApproval({ runId }),
            budgetFor(task) {
              check();
              return workers.budgetFor(task);
            },
            async bindWorker(candidate, task, workerSignal) {
              await writer.flush();
              check();
              const handler = await workers.bindWorker(
                candidate,
                task,
                workerSignal,
                check,
              );
              if (!handler) return;
              return (history, tools, stepSignal) => {
                check();
                return handler(history, tools, stepSignal);
              };
            },
            async review(review) {
              const { round, proposal } = review;
              return (await waitForApproval({ runId, round, proposal }, review))
                ? "approve"
                : "return";
            },
          },
          signal,
          channel,
          runId,
        );
        await writer.flush();
        return report;
      } finally {
        unsubscribe();
        pending?.settle(false);
        active = undefined;
        publish();
      }

      async function waitForApproval(
        approval: TeamApproval,
        review?: TeamReview,
      ): Promise<boolean> {
        await writer.flush();
        check();
        if (options.authorize) {
          const approved = await options.authorize(
            structuredClone({ ...approval, plan, review }),
            signal,
          );
          check();
          return approved === true;
        }
        return new Promise((resolve) => {
          pending = {
            approval: Object.freeze(approval),
            settle(approved) {
              pending = undefined;
              resolve(approved);
              publish();
            },
          };
          publish();
        });
      }
    },
  };
}
