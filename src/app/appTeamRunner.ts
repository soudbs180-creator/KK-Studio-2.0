import {
  createAgentRegistry,
  createDispatcher,
} from "../features/agent-dispatch/index.ts";
import {
  isTeamTextSafe,
  type TeamPlan,
  type TeamReport,
  type TeamWorkers,
} from "../features/agent/index.ts";
import {
  generateText,
  GenerationProviderError,
  readProviderConnections,
  reserveProviderSubmissionAsync,
} from "../features/creation/index.ts";
import { canScheduleConnection } from "../domain/providerConnections.ts";
import { enabledModelsForConnection } from "../features/models/index.ts";
import { isLocalProviderUrl } from "../domain/providerUrl.ts";

type TeamInput = Omit<TeamPlan, "supervisorId">;
type RunState = { scope: string; report?: TeamReport; failure?: string };

export interface AppTeamProvider {
  readConnections: typeof readProviderConnections;
  reserve(
    binding: Parameters<typeof reserveProviderSubmissionAsync>[0],
  ): Promise<{
    assertCurrent(): void;
    release(): void | Promise<void>;
  }>;
}

export function createAppTeamRunner(
  collaboration: {
    runTeam(
      plan: TeamPlan,
      workers: TeamWorkers,
      signal: AbortSignal,
      runId?: string,
    ): Promise<TeamReport>;
  },
  allowedModels: () => readonly string[] | undefined,
  currentScope: () => string,
  provider: AppTeamProvider = {
    readConnections: readProviderConnections,
    reserve: reserveProviderSubmissionAsync,
  },
) {
  const registry = createAgentRegistry();
  const dispatcher = createDispatcher({ registry });
  let running = false;
  const runs = new Map<string, RunState>();
  return {
    start(plan: TeamInput, signal: AbortSignal) {
      signal.throwIfAborted();
      if (running) throw new Error("已有团队运行，请先等待或接管。");
      const runId = crypto.randomUUID();
      const state: RunState = { scope: currentScope() };
      runs.set(runId, state);
      if (runs.size > 8) runs.delete(runs.keys().next().value!);
      running = true;
      // Once acknowledged, the host owns the run independently of the requesting turn.
      void run(plan, new AbortController().signal, runId)
        .then(
          (report) => {
            state.report = report;
          },
          (error: unknown) => {
            state.failure =
              error instanceof Error && isTeamTextSafe(error.message)
                ? error.message.slice(0, 200)
                : "团队运行失败，请检查当前画布与本机连接。";
          },
        )
        .finally(() => {
          running = false;
        });
      return { runId, status: "started" };
    },
    get(runId: string, resultIndex?: number) {
      const state = runs.get(runId);
      if (!state || state.scope !== currentScope())
        throw new Error("当前聊天找不到此团队运行。");
      const { report } = state;
      if (!report)
        return state.failure
          ? { runId, status: "failed", reason: state.failure }
          : { runId, status: "active" };
      const result =
        resultIndex === undefined ? undefined : report.results[resultIndex];
      return {
        runId,
        status: report.stop,
        resultCount: report.results.length,
        decision: result
          ? report.decisions.find(({ round }) => round === result.round)
          : report.decisions.at(-1),
        result,
        dependsOn:
          result &&
          report.topology.find(({ taskId }) => taskId === result.taskId)
            ?.dependsOn,
      };
    },
  };

  async function run(plan: TeamInput, signal: AbortSignal, runId: string) {
    if (!globalThis.navigator?.locks)
      throw new Error("当前浏览器不支持安全的本机代理租约，未提交团队任务。");
    const scope = currentScope();
    const models = allowedModels();
    const connections = provider
      .readConnections()
      .filter(
        (connection) =>
          connection.authMode === "none" &&
          !connection.credentialRef &&
          connection.baseUrl &&
          isLocalProviderUrl(connection.baseUrl) &&
          canScheduleConnection(connection, "text"),
      )
      .flatMap((connection) => {
        const model = enabledModelsForConnection(connection).find(
          (candidate) =>
            candidate.kind === "text" &&
            (!models || models.includes(candidate.id)),
        );
        return model ? [{ ...connection, model: model.id }] : [];
      });
    const byId = new Map(
      connections.map((connection) => [connection.id, connection]),
    );
    for (const { id } of registry.getAll())
      if (!byId.has(id)) registry.unregister(id);
    for (const connection of connections) {
      const previous = registry.get(connection.id);
      registry.register({
        id: connection.id,
        kind: connection.protocol === "ollama" ? "ollama" : "openai-compat",
        roleHint: "worker",
        capabilities: ["text.generate"],
        health: "ok",
        costTier: "free",
        quota: previous?.quota ?? { exhausted: false },
      });
    }
    if (
      plan.tasks.some(
        (task) =>
          task.capability !== "text.generate" ||
          (task.workerId !== undefined && !byId.has(task.workerId)),
      )
    )
      throw new Error("团队工单需要当前聊天可用的本机文本代理。");
    if (!connections.length)
      throw new Error("请配置本机免密文本连接，并在当前聊天中允许对应模型。");
    const workers: TeamWorkers = {
      dispatcher,
      budgetFor: ({ workerId }) => ({
        budgetClass: "free",
        excludeCandidateIds: workerId
          ? [...byId.keys()].filter((id) => id !== workerId)
          : undefined,
      }),
      bindWorker(candidate, _task, _workerSignal, assertCurrent) {
        const connection = byId.get(candidate.id);
        if (!connection?.baseUrl || !connection.model) return;
        const { baseUrl, model } = connection;
        return async (history, _tools, workerSignal = signal) =>
          await navigator.locks.request(
            `kk-studio:team-worker:${connection.id}`,
            { signal: workerSignal },
            async () => {
              assertCurrent();
              workerSignal.throwIfAborted();
              const lease = await provider.reserve({
                id: connection.id,
                model,
                baseUrl,
                protocol: connection.protocol,
                authMode: "none",
                localText: true,
                kind: "text",
                referenceCount: 0,
              });
              const requestId = crypto.randomUUID();
              try {
                const text = await generateText({
                  model,
                  providerBaseUrl: baseUrl,
                  protocol: connection.protocol,
                  authMode: "none",
                  localOnly: true,
                  prompt: history.map(({ content }) => content).join("\n\n"),
                  idempotencyKey: requestId,
                  signal: workerSignal,
                  beforeRequest() {
                    assertCurrent();
                    if (currentScope() !== scope)
                      throw new Error("团队工单所属项目或聊天已切换。");
                    const currentModels = allowedModels();
                    if (currentModels && !currentModels.includes(model))
                      throw new Error("当前聊天的模型授权已变化。");
                    lease.assertCurrent();
                    if (
                      dispatcher.selectNext({
                        capability: "text.generate",
                        excludeCandidateIds: [...byId.keys()].filter(
                          (id) => id !== candidate.id,
                        ),
                      }).candidate?.id !== candidate.id
                    )
                      throw new Error("原连接已进入冷却或不可用，工单未发送。");
                  },
                  onRequestStart() {},
                });
                return { done: true, structuredData: { text } };
              } catch (error) {
                if (
                  !workerSignal.aborted &&
                  error instanceof GenerationProviderError
                )
                  dispatcher.handleFailure(candidate.id, error, {
                    capability: "text.generate",
                  });
                throw error;
              } finally {
                await lease.release();
              }
            },
          );
      },
      propose: ({ results }) =>
        results.every(({ status }) => status === "completed")
          ? results.every(({ output }) => output?.text)
            ? "accept"
            : "rework"
          : "reject",
    };
    return collaboration.runTeam(
      { ...plan, supervisorId: "kk-local-supervisor" },
      workers,
      signal,
      runId,
    );
  }
}

export type AppTeamRunner = ReturnType<typeof createAppTeamRunner>;
