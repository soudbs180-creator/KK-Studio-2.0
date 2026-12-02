import { signalPipeline } from "../../../../packages/creation-contracts/index.ts";
import { runAgentLoop } from "../../../domain/agentLoop.ts";
import type { DelegationPipeline } from "./delegationPipeline.ts";
import type { SubagentFoldbackResult } from "./foldbackContract.ts";
import {
  parseTeamPlan,
  isTeamTextSafe,
  teamAssetRef,
  type TeamDecision,
  type TeamEvent,
  type TeamPlan,
  type TeamPorts,
  type TeamReview,
  type TeamReport,
  type TeamStop,
  type TeamTask,
  type TeamTaskReceipt,
} from "./teamContract.ts";

export const teamTakeover = new Error("人工接管");

function fingerprint({ status, reason, output, assetRefs }: TeamTaskReceipt) {
  return JSON.stringify([status, reason, output?.text, [...assetRefs].sort()]);
}

function untilAbort<T>(
  signal: AbortSignal,
  run: () => T | Promise<T>,
): Promise<T> {
  signal.throwIfAborted();
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    void Promise.resolve()
      .then(() => {
        signal.throwIfAborted();
        return run();
      })
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", abort));
  });
}

export function subscribeTeamEvents(
  scope: object,
  sink: (event: TeamEvent) => void | Promise<void>,
) {
  return signalPipeline.subscribe<TeamEvent>(scope, "team", (event) =>
    sink(structuredClone(event)),
  );
}

export async function runDelegatedTeam(
  pipeline: DelegationPipeline,
  maxConcurrency: number,
  input: TeamPlan,
  ports: TeamPorts,
  signal: AbortSignal,
  scope: object,
  runId: string,
): Promise<TeamReport> {
  const { mode, supervisorId, maxRounds, tasks } = parseTeamPlan(input);
  const rounds = mode === "pipeline" ? 1 : maxRounds;
  const root = {
    kind: "team",
    runId,
    mode,
    supervisorId,
    maxRounds: rounds,
  } as const;
  const emit = (event: TeamEvent) =>
    void signalPipeline.publish(scope, "team", event);
  const decisions: TeamDecision[] = [];
  const results: TeamTaskReceipt[] = [];
  const agentsInWave = new Set<string>();
  let previous = new Map<string, TeamTaskReceipt>();
  let stop: TeamStop = "failed";
  if (
    tasks.some((task) =>
      task.assetRefs.some((ref) => !ports.isProjectAsset(ref)),
    )
  )
    throw new Error("协作工单包含当前项目无法访问的资产");
  signal.throwIfAborted();
  emit({ ...root, awaitingApproval: Boolean(ports.authorize) });

  const receipt = await runAgentLoop<number>({
    maxSteps: rounds,
    initialContext: 1,
    async step(round = 1) {
      signal.throwIfAborted();
      const current = new Map<string, TeamTaskReceipt>();
      const pending = new Set(tasks);
      const taskEvent = (task: TeamTask) => ({
        kind: "task" as const,
        runId,
        round,
        taskId: task.id,
        dependsOn: task.dependsOn,
        goal: task.goal,
        role: task.role,
        workerId: task.workerId,
        inputAssetRefs: task.assetRefs,
      });
      for (const task of pending)
        emit({ ...taskEvent(task), status: "queued" });
      const authorized = await authorizeRound(round);
      if (round === 1 && authorized && ports.authorize) emit(root);
      while (authorized && pending.size && !signal.aborted) {
        const ready = [...pending]
          .filter((task) => task.dependsOn.every((id) => current.has(id)))
          .slice(0, mode === "swarm" ? Math.max(1, maxConcurrency || 1) : 1);
        agentsInWave.clear();
        for (const task of ready) pending.delete(task);
        await Promise.all(
          ready.map(async (task) => {
            const deps = task.dependsOn.map((id) => current.get(id)!);
            const result = await dispatch(task, deps, round, taskEvent(task));
            signalPipeline.run(
              { kind: "team.worker_settled", payload: result },
              ({ payload }) => ({ kind: "team.foldback", payload }),
              ({ payload }) => ({ kind: "team.commit_receipt", payload }),
              ({ payload }) => {
                if (current.has(payload.taskId)) return;
                current.set(payload.taskId, payload);
                const { status, agentId, reason, output, assetRefs } = payload;
                emit({
                  ...taskEvent(task),
                  status,
                  agentId,
                  reason,
                  output,
                  assetRefs,
                });
              },
            );
          }),
        );
      }
      for (const task of pending) {
        const result = {
          taskId: task.id,
          round,
          status: "interrupted",
          assetRefs: [],
        } as const;
        current.set(task.id, result);
        emit({ ...taskEvent(task), status: result.status });
      }
      const roundResults = tasks.map((task) => current.get(task.id)!);
      results.push(...roundResults);
      signal.throwIfAborted();
      if (!authorized) {
        stop = "returned";
        return { status: "done" };
      }
      const outcome = await reviewRound({
        runId,
        round,
        supervisorId,
        results: roundResults,
      });
      if (outcome === "rework") {
        previous = current;
        return { status: "continue", nextContext: round + 1 };
      }
      stop =
        outcome === "accept"
          ? "accepted"
          : outcome === "reject"
            ? "rejected"
            : outcome;
      return { status: "done" };
    },
  });
  if (signal.aborted)
    stop = signal.reason === teamTakeover ? "takeover" : "interrupted";
  else if (receipt.stopReason !== "done") stop = "failed";
  emit({ ...root, stop });
  const topology = tasks.map(({ id, dependsOn }) => ({
    taskId: id,
    dependsOn,
  }));
  return { runId, mode, stop, topology, decisions, results };

  async function authorizeRound(round: number) {
    if (round !== 1 || !ports.authorize) return true;
    try {
      return await untilAbort(signal, () => ports.authorize!(signal));
    } catch (error) {
      if (signal.aborted) return false;
      throw error;
    }
  }

  async function reviewRound(
    review: Omit<TeamReview, "proposal">,
  ): Promise<TeamDecision["outcome"]> {
    const { round, results: roundResults } = review;
    const succeeded = roundResults.every(
      (result) => result.status === "completed",
    );
    const proposal =
      (await untilAbort(signal, () =>
        ports.propose?.(structuredClone(review), signal),
      )) ?? (succeeded ? "accept" : "reject");
    signal.throwIfAborted();
    if (
      !["accept", "rework", "reject"].includes(proposal) ||
      (proposal === "accept" && !succeeded)
    )
      throw new Error("裁决与工单结果不一致");
    const checkpoint = {
      kind: "review",
      runId,
      round,
      supervisorId,
      proposal,
      taskIds: roundResults.map(({ taskId }) => taskId),
    } as const;
    emit(checkpoint);
    let outcome: TeamDecision["outcome"] = "failed";
    let reviewedBy: TeamDecision["reviewedBy"];
    try {
      const human = await untilAbort(signal, () =>
        ports.review(structuredClone({ ...review, proposal }), signal),
      );
      if (!signal.aborted) {
        reviewedBy = "human";
        if (human === "approve") {
          const stagnant =
            previous.size > 0 &&
            roundResults.every((result) => {
              const last = previous.get(result.taskId);
              return last && fingerprint(last) === fingerprint(result);
            });
          outcome =
            proposal !== "rework"
              ? proposal
              : round === rounds
                ? "round_limit"
                : stagnant
                  ? "no_progress"
                  : "rework";
        } else if (human === "return") outcome = "returned";
        else if (human === "takeover") outcome = "takeover";
        else throw new Error("无效的人工裁决");
      }
    } finally {
      if (signal.aborted)
        outcome = signal.reason === teamTakeover ? "takeover" : "interrupted";
      decisions.push({ round, supervisorId, proposal, outcome, reviewedBy });
      emit({ ...checkpoint, outcome });
    }
    return outcome;
  }

  async function dispatch(
    task: TeamTask,
    deps: readonly TeamTaskReceipt[],
    round: number,
    event: Omit<Extract<TeamEvent, { kind: "task" }>, "status">,
  ): Promise<TeamTaskReceipt> {
    const base = { taskId: task.id, round, assetRefs: [] };
    if (signal.aborted) return { ...base, status: "interrupted" };
    if (deps.some((dep) => dep.status !== "completed"))
      return { ...base, status: "failed", reason: "dependency_failed" };
    let agentId: string | undefined;
    try {
      const budget = ports.budgetFor(structuredClone(task));
      if (round > 1 && budget.budgetClass === "paid")
        return { ...base, status: "failed", reason: "budget_confirmation" };
      const request = {
        capability: task.capability,
        budgetClass: budget.budgetClass,
        budget: budget.budget,
        estimatedCost: budget.estimatedCost,
        excludeCandidateIds: budget.excludeCandidateIds,
      };
      const spread = ports.dispatcher.selectNext({
        ...request,
        excludeCandidateIds: [
          ...(request.excludeCandidateIds ?? []),
          ...agentsInWave,
        ],
      });
      const { candidate, status } =
        spread.status !== "selected" && agentsInWave.size
          ? ports.dispatcher.selectNext(request)
          : spread;
      if (status !== "selected" || !candidate)
        return {
          ...base,
          status: "failed",
          reason:
            status === "needs_confirmation"
              ? "budget_confirmation"
              : "unavailable",
        };
      agentId = /^[-\w:.]{1,100}$/.test(candidate.id)
        ? candidate.id
        : undefined;
      agentsInWave.add(candidate.id);
      const assetRefs = [
        ...new Set([
          ...task.assetRefs,
          ...deps.flatMap((dep) => dep.assetRefs),
          ...(previous.get(task.id)?.assetRefs ?? []),
        ]),
      ].slice(0, 24);
      if (assetRefs.some((ref) => !ports.isProjectAsset(ref)))
        throw new Error("资产已不可访问");
      const bindSignal = AbortSignal.any([signal, AbortSignal.timeout(30_000)]);
      const handler = await untilAbort(bindSignal, () =>
        ports.bindWorker(
          candidate,
          { taskId: task.id, round, assetRefs: [...assetRefs] },
          bindSignal,
        ),
      );
      if (!handler)
        return { ...base, agentId, status: "failed", reason: "unavailable" };
      signal.throwIfAborted();
      emit({ ...event, status: "running", agentId });
      const result = await pipeline.dispatchTask(
        {
          taskId: `${runId}:${round}:${task.id}`,
          subagentRole: task.role,
          taskType: task.capability,
          goal: task.goal,
          allowedTools: [],
          inputs: {
            assetRefs,
            dependencies: deps.map(({ taskId, output }) => ({
              taskId,
              output,
            })),
            previous: previous.get(task.id)?.output,
          },
        },
        (history, tools, stepSignal = signal) =>
          untilAbort(stepSignal, () => handler(history, tools, stepSignal)),
        { signal, ephemeral: true },
      );
      if (signal.aborted) return { ...base, agentId, status: "interrupted" };
      return foldbackReceipt(result, { ...base, agentId }, (ref) =>
        ports.isProjectAsset(ref),
      );
    } catch {
      return {
        ...base,
        agentId,
        status: signal.aborted ? "interrupted" : "failed",
      };
    }
  }
}

function foldbackReceipt(
  result: SubagentFoldbackResult,
  base: Pick<TeamTaskReceipt, "taskId" | "round" | "agentId">,
  isProjectAsset: TeamPorts["isProjectAsset"],
): TeamTaskReceipt {
  const refs =
    result.status === "success"
      ? [...new Set(result.artifactRefs ?? [])]
          .filter(
            (ref) => teamAssetRef.safeParse(ref).success && isProjectAsset(ref),
          )
          .slice(0, 24)
      : [];
  const text = result.status === "success" && result.structuredData?.text;
  if (typeof text === "string" && !isTeamTextSafe(text))
    return {
      ...base,
      status: "failed",
      reason: "sensitive_output",
      assetRefs: [],
    };
  return {
    ...base,
    status: result.status === "success" ? "completed" : result.status,
    assetRefs: refs,
    ...(typeof text === "string" && {
      output: { text: text.trim().slice(0, 800) },
    }),
  };
}
