import type {
  Stage,
  StagePlan,
  StageWorkItem,
} from "../../domain/stagePlan.ts";
import type {
  VisualPlan,
  VisualReviewReport,
} from "../../../packages/creation-contracts/index.ts";
import { ThreePhaseFlowCoordinator } from "./threePhaseFlow.ts";
import { prepareAgentOperationPlan } from "./agentOperationPlan.ts";
import type { CanvasAgentOp } from "./agentTypes.ts";
import {
  nextStageWorkItem,
  type StageDecisionInput,
  type StageOrchestrator,
} from "./orchestrator.ts";
import {
  resolveStopReason,
  runAgentLoop,
  type LoopStopReason,
} from "../../domain/agentLoop.ts";
import {
  waitForCreationTask,
  type CreationProject,
} from "../creation/index.ts";
import type { CanvasCollectionItem } from "../../domain/canvasItems.ts";
import { stageGenerationParameters } from "../../domain/stageGenerationParameters.ts";
import { closeWorkTicket, openWorkTicket } from "./superagentSession.ts";
import {
  assertVisualPlanScope,
  assertVisualStageAdmission,
} from "./visualExecutionCoordinator.ts";
import {
  visualReviewTargets,
  type VisualReviewTarget,
} from "./visualReviewTargets.ts";

export interface StageVisualReviewRequest {
  plan: VisualPlan;
  candidates: readonly (VisualReviewTarget & { item: CanvasCollectionItem })[];
  references: readonly CanvasCollectionItem[];
}

export function createStageExecution(options: {
  getProject(): CreationProject | undefined;
  orchestrator: StageOrchestrator;
  commit(project: CreationProject): void;
  flush(): Promise<void>;
  resolveConnection(work: { model?: string; kind: string }): string;
  approveVisualBudget?(
    input: Pick<NonNullable<StagePlan["visual"]>, "proposal"> & {
      stage: Stage;
      connections: ReadonlyMap<string, string>;
    },
    signal: AbortSignal,
  ): Promise<boolean>;
  reviewVisualWork?(
    input: StageVisualReviewRequest,
    signal: AbortSignal,
  ): Promise<VisualReviewReport[]>;
  generate(
    node: CanvasCollectionItem,
    prompt: string,
    signal: AbortSignal,
    validateScope: () => string | undefined,
  ): Promise<{ taskId?: string; error?: string }>;
  cancelTask(id: string): void;
  retryTask?(projectId: string, taskId: string): string | undefined;
}) {
  const active = new Map<
    string,
    { controller: AbortController; visualPlanId?: string }
  >();
  return {
    cancel(projectId: string) {
      const run = active.get(projectId);
      if (!run || run.controller.signal.aborted) return;
      run.controller.abort();
      if (run.visualPlanId && options.getProject()?.id === projectId) {
        const current = options.getProject();
        const plan = current?.stagePlans?.find(
          (entry) => entry.id === run.visualPlanId,
        );
        if (plan?.visual?.chatId === current?.activeChatId)
          options.orchestrator.takeOverVisualPlan(projectId, run.visualPlanId);
      }
    },
    async execute(
      projectId: string,
      input: {
        planId: string;
        stageIndex: number;
        expectedRevision: number;
        repairOnly?: boolean;
      },
      decision?: StageDecisionInput,
    ) {
      if (active.has(projectId)) throw new Error("阶段正在执行，请等待或取消");
      const initial = options.getProject();
      if (initial?.id !== projectId)
        throw new Error("项目已切换，请重新打开阶段计划");
      const initialPlan = initial.stagePlans?.find(
        (plan) => plan.id === input.planId,
      );
      const initialStage = initialPlan?.stages.find(
        (stage) => stage.index === input.stageIndex,
      );
      if (!initialPlan || !initialStage) throw new Error("阶段计划不存在");
      if (initialPlan.revision !== input.expectedRevision)
        throw new Error("计划已变化，请重新审阅");
      if (
        decision &&
        (decision.planId !== input.planId ||
          decision.stageIndex !== input.stageIndex ||
          decision.expectedRevision !== input.expectedRevision ||
          decision.gate !== "plan" ||
          decision.decision !== "approve" ||
          initialStage.status !== "plan_review")
      )
        throw new Error("审批与待执行阶段不一致，请重新审阅。");
      assertVisualPlanScope(initialPlan, initial.activeChatId);
      const reviewPort =
        initialPlan.visual &&
        initialStage.workItems.every(
          (item) => item.visualStep?.kind === "review",
        )
          ? options.reviewVisualWork
          : undefined;
      assertVisualStageAdmission(
        initialPlan,
        initialStage,
        Boolean(reviewPort),
      );
      const repairOnly = input.repairOnly === true;
      if (
        repairOnly &&
        (!reviewPort || initialStage.status !== "blocked" || decision)
      )
        throw new Error("当前阶段没有待复审的局部返工。");

      const signalController = new AbortController();
      active.set(projectId, {
        controller: signalController,
        visualPlanId: initialPlan.visual ? initialPlan.id : undefined,
      });
      const signal = signalController.signal,
        chatId = initial.activeChatId;
      const read = ({ settlingReceipt = false } = {}) => {
        if (!settlingReceipt) signal.throwIfAborted();
        const p = options.getProject();
        if (
          !p ||
          p.id !== projectId ||
          (!settlingReceipt && p.activeChatId !== chatId)
        )
          throw new Error("项目或聊天已切换，阶段未继续派发");
        const plan = p.stagePlans?.find((p) => p.id === input.planId),
          stage = plan?.stages.find((s) => s.index === input.stageIndex);
        if (!plan || !stage) throw new Error("阶段计划不存在");
        return { project: p, plan, stage };
      };
      const flow = new ThreePhaseFlowCoordinator();
      let ticketId: string | undefined;
      let stopReason: LoopStopReason | undefined;
      let unsubmittedWorkId: string | undefined;
      let executionStarted = false;
      try {
        const { project, plan, stage } = read();
        validateStage();
        function validateStage() {
          if (!stage.workItems.length) throw new Error("阶段没有可执行工作项");
          if (reviewPort) return;
          if (stage.workItems.some((w) => w.kind === "merge"))
            throw new Error("合成工作项需先选择真实合成工作流；本阶段尚未提交");
          if (stage.workItems.some((w) => !w.model))
            throw new Error("请为每个工作项指定已配置的真实模型，再批准执行");
          stage.workItems.forEach(stageGenerationParameters);
        }
        const connections = new Map(
          (reviewPort ? [] : stage.workItems)
            .filter((work) => work.status !== "succeeded" && !work.taskId)
            .map((work) => [work.id, options.resolveConnection(work)]),
        );
        if (plan.visual && !reviewPort) {
          if (
            !decision &&
            (stage.status !== "doing" ||
              (stage.approvalGate === "plan" &&
                stage.planApprovedAt === undefined))
          )
            throw new Error("请先批准当前阶段计划");
          const confirmed = await options.approveVisualBudget?.(
            { proposal: plan.visual.proposal, stage, connections },
            signal,
          );
          const latest = read();
          if (!confirmed) throw new Error("未确认本阶段预算，任务未发送。");
          if (
            latest.plan.revision !== plan.revision ||
            latest.project.items !== project.items ||
            stage.workItems.some(
              (work) =>
                connections.has(work.id) &&
                options.resolveConnection(work) !== connections.get(work.id),
            )
          )
            throw new Error("方案、画布或模型连接已变化，请重新确认预算。");
        }
        executionStarted = true;
        ticketId = openWorkTicket(projectId, {
          id: `stage:${plan.id}:${stage.index}:${plan.revision}:${Date.now()}`,
          threadId: `${projectId}:${plan.id}`,
          text: stage.goal || stage.name,
          source: "canvas",
          explicit: true,
        });
        const { planId } = flow.startPlanning(stage.goal);
        const tool = reviewPort ? "stage_visual_review" : "stage_generate";
        const ops: CanvasAgentOp[] = (reviewPort ? [] : stage.workItems)
          .filter((w) => w.status === "queued")
          .flatMap((work): CanvasAgentOp[] => {
            const id = work.sourceNodeId ?? `stage-${crypto.randomUUID()}`;
            return [
              {
                type: "add_node",
                id,
                nodeType: work.kind,
                title: work.id,
                metadata: {
                  model: work.model,
                  prompt: work.reworkPrompt ?? work.prompt,
                },
              },
              {
                type: "run_generation",
                nodeId: id,
                mode: work.kind as "text" | "image" | "video" | "audio",
                model: work.model,
                prompt: work.reworkPrompt ?? work.prompt,
              },
            ];
          });
        const preview = prepareAgentOperationPlan(ops, project, null);
        const { checkpoint } = flow.compilePlan(
          {
            planId,
            title: stage.name,
            userPrompt: stage.goal,
            requestedTools: [tool],
            suggestedStepQuota: stage.workItems.length,
            items: stage.workItems.map((w) => ({
              id: w.id,
              kind: w.kind as "text" | "image" | "video" | "audio",
              goal: w.reworkPrompt ?? w.prompt,
              estimatedDurationMs: 0,
              toolToUse: tool,
              dependencies: w.dependencies,
            })),
          },
          {
            costTier: "medium",
            estimatedTokens: 0,
            triggeredGates: [],
            reversibility: "partial_undo",
            affectedNodeIds: [],
            externalEndpointsContacted: [],
            securityRiskLevel: "low",
          },
          true,
        );
        const approved = flow.approveCheckpoint(checkpoint.checkpointId, {
          authorizedBy: "User",
        });
        if (decision) options.orchestrator.decideStage(decision, projectId);
        else if (
          (!repairOnly && stage.status !== "doing") ||
          (stage.approvalGate === "plan" && stage.planApprovedAt === undefined)
        )
          throw new Error("请先批准当前阶段计划");
        options.orchestrator.bindExecution(
          plan.id,
          stage.index,
          read().plan.revision,
          {
            ...approved.mandate,
            allowedTools: [...approved.mandate.allowedTools],
          },
        );
        await options.flush();
        const started = read();
        const pending = started.stage.workItems
          .filter((work) =>
            repairOnly
              ? work.status === "failed" &&
                visualReviewTargets(started.project, started.plan, work, true)
                  .length > 0
              : work.status !== "succeeded",
          )
          .map((work) => work.id);
        if (repairOnly && !pending.length)
          throw new Error("暂未找到已归档、与该审核绑定的返工结果。");
        let reviewBlocked: string | undefined;
        const receipt = await runAgentLoop<string[]>({
          initialContext: pending,
          maxSteps: Math.max(1, pending.length),
          async step(remaining = []) {
            try {
              const next = remaining.length
                ? await advanceWorkItem(remaining)
                : remaining;
              if (next.length) return { status: "continue", nextContext: next };
              return {
                status: "done",
                counted: remaining.length > 0,
              };
            } catch (error) {
              return {
                status: signal.aborted ? "interrupted" : "error",
                error,
              };
            }
          },
        });
        if (receipt.stopReason !== "done") {
          stopReason = receipt.stopReason;
          throw (
            ("error" in receipt ? receipt.error : undefined) ??
            new Error("阶段未能推进到结果审批")
          );
        }
        if (reviewBlocked) throw new Error(reviewBlocked);

        const settled = read();
        if (repairOnly) {
          if (
            settled.stage.workItems.some((work) => work.status !== "succeeded")
          )
            throw new Error("已复审本次返工，其他审核工作项仍需处理。");
          options.orchestrator.retryStage(
            plan.id,
            stage.index,
            settled.plan.revision,
            projectId,
          );
        }
        closeWorkTicket(projectId, ticketId, "ready");
        options.orchestrator.requestStageApproval(
          plan.id,
          stage.index,
          "result",
          read().plan.revision,
          projectId,
        );
        await options.flush();

        flow.completeExecution("工作项已完成，等待用户审阅结果");

        async function advanceWorkItem(remaining: string[]) {
          const current = read();
          const work = nextStageWorkItem(current.plan, stage.index, remaining);
          if (!work) throw new Error("工作项依赖未完成或存在循环，阶段已停止");
          if (
            !(repairOnly
              ? work.status === "failed"
              : ["queued", "running"].includes(work.status))
          )
            throw new Error("请先解除阻断后重试失败工作项");
          if (reviewPort) {
            await reviewWork(current, work, reviewPort);
            return remaining.filter((id) => id !== work.id);
          }
          const taskId = await acceptWorkItem(work);
          async function acceptWorkItem(work: StageWorkItem) {
            let taskId = work.taskId;
            if (taskId && work.status === "queued") {
              const old = read().project.tasks.find((t) => t.id === taskId);
              if (!old || old.status === "unknown")
                throw new Error("原任务受理状态不明，请先核对供应商");
              options.orchestrator.updateWorkItem({
                planId: plan.id,
                stageIndex: stage.index,
                workItemId: work.id,
                expectedRevision: read().plan.revision,
                status: "running",
              });
              await options.flush();
              read();
              if (
                old.status !== "succeeded" &&
                old.status !== "running" &&
                old.status !== "queued"
              ) {
                const retried = options.retryTask?.(projectId, taskId);
                if (!retried)
                  throw new Error(
                    "原任务没有安全可重试的输出，请在任务面板核对后继续",
                  );
                taskId = retried;
                options.orchestrator.bindWorkItemTask(
                  plan.id,
                  stage.index,
                  work.id,
                  read({ settlingReceipt: true }).plan.revision,
                  taskId,
                );
                await options.flush();
                read();
              }
            }
            if (!taskId) {
              if (work.status === "running")
                throw new Error(
                  "工作项已开始但受理记录不明，请核对任务后再恢复，不能重复提交",
                );
              const check = flow.executeStep("stage_generate");
              if (!check.allowed) throw new Error(check.reason);
              const planned = preview.ops.find(
                (op) => op.type === "add_node" && op.title === work.id,
              );
              const sourceId =
                work.sourceNodeId ??
                (planned?.type === "add_node" ? planned.id : undefined);
              if (!sourceId) throw new Error("缺少已批准的节点身份");
              unsubmittedWorkId = work.id;
              options.orchestrator.updateWorkItem({
                planId: plan.id,
                stageIndex: stage.index,
                workItemId: work.id,
                expectedRevision: current.plan.revision,
                status: "running",
                sourceNodeId: sourceId,
              });
              const node: CanvasCollectionItem = {
                id: sourceId,
                kind: work.kind as CanvasCollectionItem["kind"],
                title: work.id,
                description: stage.name,
                model: work.model,
                providerConnectionId: connections.get(work.id),
                parameters: stageGenerationParameters(work),
                prompt: work.reworkPrompt ?? work.prompt,
              };
              const p = read().project;
              if (!p.items.some((i) => i.id === node.id))
                options.commit({ ...p, items: [...p.items, node] });
              await options.flush();
              read();
              unsubmittedWorkId = undefined;
              const receipt = await options.generate(
                node,
                node.prompt!,
                signal,
                () => {
                  try {
                    read();
                  } catch {
                    return "项目或聊天已切换，阶段未继续派发";
                  }
                },
              );
              if (!receipt.taskId) {
                unsubmittedWorkId = work.id;
                throw new Error(receipt.error ?? "任务未受理");
              }
              taskId = receipt.taskId;
              // Accepted task IDs belong to the project even after a chat switch.
              options.orchestrator.bindWorkItemTask(
                plan.id,
                stage.index,
                work.id,
                read({ settlingReceipt: true }).plan.revision,
                taskId,
              );
              await options.flush();
              read();
              if (receipt.error) throw new Error(receipt.error);
            }

            return taskId;
          }
          const task = await waitForCreationTask({
            getProject: () => {
              try {
                return read().project;
              } catch {
                return undefined;
              }
            },
            taskId,
            signal,
            cancel: options.cancelTask,
          });
          options.orchestrator.updateWorkItem({
            planId: plan.id,
            stageIndex: stage.index,
            workItemId: work.id,
            expectedRevision: read().plan.revision,
            status: "succeeded",
            assetId: task.outputs?.find((o) => o.assetId)?.assetId,
          });
          await options.flush();
          return remaining.filter((id) => id !== work.id);
        }
        async function reviewWork(
          current: ReturnType<typeof read>,
          work: StageWorkItem,
          review: NonNullable<typeof reviewPort>,
        ) {
          const proposal = current.plan.visual!.proposal;
          const targets = visualReviewTargets(
            current.project,
            current.plan,
            work,
            repairOnly,
          );
          if (!targets.length)
            throw new Error(
              "没有可审核的新候选原图，请核对前序归档或局部返工结果。",
            );
          const candidates = targets.map((target, index) => ({
            ...target,
            item: {
              id: target.candidateAssetId,
              title: `审核候选 ${index + 1}`,
              description: stage.name,
              kind: "image" as const,
              assetId: target.candidateAssetId,
            },
          }));
          const referenceIds = new Set(
            proposal.assetBindings.references.map(({ assetId }) => assetId),
          );
          if (proposal.preservedContent.sourceAssetId)
            referenceIds.add(proposal.preservedContent.sourceAssetId);
          const references = [...referenceIds].map((id) => {
            const item = current.project.items.find(
              (entry) => entry.assetId === id && entry.kind === "image",
            );
            if (!item) throw new Error("方案参考原件已不在当前画布中。");
            return item;
          });
          const allowed = flow.executeStep("stage_visual_review");
          if (!allowed.allowed) throw new Error(allowed.reason);
          const reports = await review(
            { plan: proposal, candidates, references },
            signal,
          );
          const latest = read();
          if (
            latest.plan.revision !== current.plan.revision ||
            latest.project.items !== current.project.items
          )
            throw new Error("审核对象或画布已变化，审核结果未写入。");
          const outcome = options.orchestrator.recordVisualReviews({
            planId: current.plan.id,
            stageIndex: stage.index,
            workItemId: work.id,
            expectedRevision: latest.plan.revision,
            reports,
            repairOnly,
          });
          await options.flush();
          if (!outcome.approved) reviewBlocked = outcome.summary;
        }
      } catch (error) {
        stopReason ??= resolveStopReason({
          status: signal.aborted ? "interrupted" : "error",
        });
        const interrupted = stopReason === "interrupted";
        closeWorkTicket(projectId, ticketId, "failed");
        flow.failExecution(
          error instanceof Error ? error.message : "阶段执行失败",
        );
        if (executionStarted) await recordFailure();
        else if (signal.aborted && initialPlan.visual) await options.flush();
        async function recordFailure() {
          const p = options.getProject();
          if (p?.id === projectId && p.activeChatId === chatId) {
            let plan = p.stagePlans?.find((plan) => plan.id === input.planId);
            const stage = plan?.stages.find(
              (s) => s.index === input.stageIndex,
            );
            if (plan && stage?.status === "doing") {
              for (const work of stage.workItems.filter(
                (w) =>
                  w.status === "running" &&
                  (w.taskId || w.id === unsubmittedWorkId),
              )) {
                if (interrupted && work.taskId) options.cancelTask(work.taskId);
                plan = options.orchestrator.updateWorkItem({
                  planId: plan.id,
                  stageIndex: stage.index,
                  workItemId: work.id,
                  expectedRevision: plan.revision,
                  status: interrupted ? "cancelled" : "failed",
                  error:
                    error instanceof Error ? error.message : "阶段执行失败",
                });
              }
              options.orchestrator.markStageBlocked(
                plan.id,
                stage.index,
                plan.revision,
              );
              await options.flush();
            }
          }
        }
        throw error;
      } finally {
        active.delete(projectId);
      }
    },
  };
}
