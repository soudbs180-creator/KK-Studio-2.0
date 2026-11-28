import { z } from "zod";
import {
  resolveStopReason,
  resume,
  runAgentLoop,
  type LoopStep,
  type LoopStopReason,
} from "../../domain/agentLoop.ts";
import type {
  ConfirmationCheckpoint,
  RichStatuslinePayload,
} from "../../domain/agentWorkflow.ts";
import type { AgentOpResult } from "./agentConnection.ts";
import type { CanvasAgentOp, CanvasAgentSnapshot } from "./agentTypes.ts";
import {
  type AgentOperationPlan,
  operationSnapshotIdentity,
} from "./agentOperationPlan.ts";
import { RouterWorkerEngine } from "./router.ts";
import { WorkerPoolManager } from "./workerSession.ts";
import { ThreePhaseFlowCoordinator } from "./threePhaseFlow.ts";
import { ToolRegistry } from "./toolRegistry.ts";
import {
  SecurityHookEngine,
  createMcpStdioCommandGuard,
  createSecretLeakGuard,
} from "./preInvocation.ts";
import {
  StatuslineBroadcaster,
  type StatuslineListener,
} from "./statuslineIpc.ts";
import {
  DelegationPipeline,
  type SandboxExecutionOptions,
  type SubagentFoldbackResult,
  type SubagentTaskBrief,
  type SubagentTurnHandler,
} from "./delegation/index.ts";

export interface AgentOpExecutionContext {
  textModel?: string;
  mutation?: { expectedRevision: number; idempotencyKey: string };
  assertMutationCurrent?: () => void;
  signal: AbortSignal;
  modelAllowlist?: readonly string[];
  confirmPlan?: (
    checkpoint: ConfirmationCheckpoint,
    signal: AbortSignal,
  ) => Promise<boolean>;
}

export class AgentOpExecutionError extends Error {
  readonly stopReason: LoopStopReason;

  constructor(stopReason: LoopStopReason, cause: unknown) {
    super(cause instanceof Error ? cause.message : "工具执行失败", { cause });
    this.name = "AgentOpExecutionError";
    this.stopReason = stopReason;
  }
}

interface RuntimeOptions {
  getScope(): string;
  getBlockReason(): string | undefined;
}

/** Coordinates concrete host operations; model inference stays in the selected Agent. */
export class AgentToolRuntime {
  readonly #options: RuntimeOptions;
  readonly #router = new RouterWorkerEngine();
  readonly #workers = new WorkerPoolManager(3);
  readonly #statusline = new StatuslineBroadcaster();
  readonly #delegation = new DelegationPipeline({ defaultMaxConcurrency: 3 });
  #lastFoldback: SubagentFoldbackResult | null = null;

  get delegationPipeline(): DelegationPipeline {
    return this.#delegation;
  }

  get lastFoldbackResult(): SubagentFoldbackResult | null {
    return this.#lastFoldback;
  }

  async dispatchSubagent(
    brief: SubagentTaskBrief,
    customTurnHandler?: SubagentTurnHandler,
    options?: SandboxExecutionOptions,
  ): Promise<SubagentFoldbackResult> {
    const result = await this.#delegation.dispatchTask(
      brief,
      customTurnHandler,
      options,
    );
    this.#lastFoldback = result;
    return result;
  }

  constructor(options: RuntimeOptions) {
    this.#options = options;
  }

  subscribe(listener: StatuslineListener): () => void {
    return this.#statusline.subscribe(listener);
  }

  async applyOps(
    plan: AgentOperationPlan,
    context: AgentOpExecutionContext | undefined,
    execute: (
      ops: CanvasAgentOp[],
      context: AgentOpExecutionContext,
    ) => Promise<AgentOpResult>,
    getSnapshot: () => CanvasAgentSnapshot | null,
  ): Promise<AgentOpResult> {
    const { ops, descriptions, snapshot } = structuredClone(plan);
    if (!ops.length)
      return { applied: [], rejected: [], tasks: [], stopReason: "done" };
    const snapshotIdentity = operationSnapshotIdentity(snapshot);
    const scope = this.#options.getScope();
    const signal = context?.signal ?? new AbortController().signal;
    const assertCurrent = () => {
      signal.throwIfAborted();
      const blocked = this.#options.getBlockReason();
      if (blocked) throw new Error(blocked);
      if (!scope || scope !== this.#options.getScope())
        throw new Error("项目或聊天已切换，未执行旧授权操作。");
    };
    const flow = new ThreePhaseFlowCoordinator();
    const prompt = ops.map((op) => op.type).join(", ");
    const route = this.#router.classifyAndRoute({
      id: crypto.randomUUID(),
      prompt,
    });
    const workerId =
      route.route === "worker_delegate"
        ? `worker-${route.workerType}`
        : "router";
    const startedAt = Date.now();
    const emit = (state: RichStatuslinePayload["state"], step = 0, tasks = 0) =>
      this.#statusline.broadcast({
        type: "rich_statusline",
        scope,
        agent: workerId,
        state,
        progress: step * 100,
        step,
        totalSteps: 1,
        currentTool: state === "tool_use" ? "canvas_apply_ops" : null,
        durationMs: Date.now() - startedAt,
        sandboxEnabled: false,
        artifactCount: 0,
        taskCount: tasks,
        modelDisplayName: "",
        timestamp: Date.now(),
      });
    let ticketId: string | undefined;
    try {
      assertCurrent();
      const { planId } = flow.startPlanning(prompt);
      emit("thinking");
      const generationCount = ops.filter(
        (op) => op.type === "run_generation",
      ).length;
      const destructive = ops.some(
        (op) =>
          op.type === "delete_node" ||
          op.type === "delete_connections" ||
          op.type === "canvas_operation",
      );
      const { checkpoint, requiresConfirmation } = flow.compilePlan(
        {
          planId,
          title: "画布操作计划",
          userPrompt: descriptions.join("；"),
          items: descriptions.map((goal, index) => ({
            id: `op-${index}`,
            kind: "canvas_op",
            goal,
            estimatedDurationMs: 0,
            toolToUse: "canvas_apply_ops",
            dependencies: [],
          })),
          requestedTools: ["canvas_apply_ops"],
          suggestedStepQuota: 1,
        },
        {
          costTier: generationCount ? "medium" : "zero",
          estimatedTokens: 0,
          triggeredGates: destructive ? ["overwrite_original"] : [],
          reversibility: "partial_undo",
          affectedNodeIds: [],
          externalEndpointsContacted: [],
          securityRiskLevel: "low",
        },
      );
      let receipt: AgentOpResult | undefined;
      const runApprovedStep = async (
        approvalId?: string,
      ): Promise<LoopStep<string>> => {
        if (signal.aborted)
          return {
            status: "interrupted",
            error: signal.reason,
            counted: false,
          };
        assertCurrent();
        if (requiresConfirmation && approvalId !== checkpoint.checkpointId)
          throw new Error("操作计划未获授权，未删除节点或提交生成。");
        const { ticket } = flow.approveCheckpoint(checkpoint.checkpointId, {
          authorizedBy: requiresConfirmation ? "User" : "Router",
          workerId,
        });
        ticketId = ticket.ticketId;
        const security = new SecurityHookEngine();
        security.addHook(createSecretLeakGuard());
        security.addHook(createMcpStdioCommandGuard());
        security.addHook(() => {
          assertCurrent();
          return { allow: true };
        });
        const registry = new ToolRegistry(security);
        let operation: Promise<AgentOpResult> | undefined;
        registry.registerTool({
          name: "canvas_apply_ops",
          description: "Apply authorized operations to the current project",
          riskLevel: generationCount || destructive ? "sensitive" : "safe",
          parameters: z.object({
            ops: z.array(z.record(z.string(), z.unknown())).min(1).max(500),
          }),
          timeoutMs: 120000,
          execute: async (_args, execution) => {
            assertCurrent();
            emit("tool_use");
            operation = execute(ops, { ...context, signal: execution.signal });
            receipt = await operation;
            if (receipt.rejected.length)
              throw new Error(
                receipt.rejected.map((item) => item.reason).join("；"),
              );
            return {
              applied: receipt.applied.length,
              rejected: receipt.rejected.map((item) => item.reason),
              tasks: receipt.tasks,
              outputs: receipt.outputs,
            };
          },
        });
        const worker = this.#workers.acquireSession({
          ticket,
          toolRegistry: registry,
          workspaceRoot: scope,
        });
        const result = await worker.executeStep(
          "canvas_apply_ops",
          { ops },
          signal,
        );
        // A cancelled host batch must settle its already accepted writes and tasks.
        if (result.stopReason === "done") {
          if (!receipt) throw new Error("工具未返回执行回执");
          this.#lastFoldback = worker.complete(
            `已执行 ${receipt.applied.length} 项画布操作`,
          );
          flow.completeExecution();
          emit("completed", 1, receipt.tasks?.length);
          return { status: "done" };
        }
        let failure: unknown = new Error(
          result.error?.message ?? "工具执行失败",
        );
        if (operation) {
          try {
            receipt = await operation;
          } catch (error) {
            failure = error;
          }
        }
        if (receipt) {
          flow.failExecution(
            failure instanceof Error ? failure.message : "工具执行失败",
          );
          emit("failed", 1, receipt.tasks?.length);
        }
        return { status: result.stopReason, error: failure };
      };

      let run = await runAgentLoop<string>({
        maxSteps: 1,
        step: requiresConfirmation
          ? () => ({ status: "parked", nextContext: checkpoint.checkpointId })
          : runApprovedStep,
      });
      if (run.stopReason === "parked") {
        emit("blocked");
        if (
          !context?.confirmPlan ||
          !(await context.confirmPlan(checkpoint, signal))
        ) {
          flow.rejectCheckpoint(checkpoint.checkpointId, "未批准本次操作");
          throw new AgentOpExecutionError(
            "interrupted",
            new Error("操作计划未获授权，未删除节点或提交生成。"),
          );
        }
        if (snapshotIdentity !== operationSnapshotIdentity(getSnapshot()))
          throw new Error("画布已变化，请重新审阅操作计划；本次未执行。");
        run = await resume(run.checkpoint, runApprovedStep);
      }
      if (!receipt)
        throw new AgentOpExecutionError(
          run.stopReason,
          "error" in run ? run.error : undefined,
        );
      return { ...receipt, stopReason: run.stopReason };
    } catch (error) {
      const failure =
        error instanceof AgentOpExecutionError
          ? error
          : new AgentOpExecutionError(
              resolveStopReason({
                status: signal.aborted ? "interrupted" : "error",
              }),
              error,
            );
      flow.failExecution(failure.message);
      emit("failed");
      throw failure;
    } finally {
      if (ticketId) this.#workers.releaseSession(ticketId);
    }
  }
}
