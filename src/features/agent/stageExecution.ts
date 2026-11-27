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
import type { VisualBudgetEntry } from "../../domain/visualPlanBudget.ts";
import { validateReplannedReferences } from "./visualTakeover.ts";
import {
  getDirectionFinishSource,
  visualDirectionRows,
} from "./visualDirections.ts";
import { closeWorkTicket, openWorkTicket } from "./superagentSession.ts";
import {
  assertVisualPlanScope,
  assertVisualStageAdmission,
  isVisualGuideStage,
} from "./visualExecutionCoordinator.ts";
import {
  visualReviewTargets,
  type VisualReviewTarget,
} from "./visualReviewTargets.ts";
import {
  isProductFidelityPlan,
  requireUniqueProductFidelityEdit,
} from "./productFidelity.ts";
import { verifyArchivedEditPixels } from "./visualReviewer.ts";

export interface StageVisualReviewRequest {
  plan: VisualPlan;
  stagePlan: StagePlan;
  reserveReview(connectionId: string, quotedUsd?: number): Promise<void>;
  candidates: readonly (VisualReviewTarget & {
    item: CanvasCollectionItem;
    directionBrief?: string;
  })[];
  references: readonly CanvasCollectionItem[];
}

interface VisualBudgetAuthorization {
  quotes: ReadonlyMap<string, number>;
  validate(
    project: CreationProject,
    plan: StagePlan,
    workId: string,
    reserved?: boolean,
  ): void;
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
      project: CreationProject;
      stagePlan: StagePlan;
      connections: ReadonlyMap<string, string>;
    },
    signal: AbortSignal,
  ): Promise<boolean | VisualBudgetAuthorization>;
  archiveVisualGuide?(
    input: { planId: string; expectedRevision: number },
    signal: AbortSignal,
    save: (
      project: CreationProject,
      item: CanvasCollectionItem,
    ) => Promise<void>,
  ): Promise<unknown>;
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
    replan(projectId: string, planId: string, revision: number) {
      if (active.has(projectId))
        throw new Error("正在确认停止状态，请稍后重排。");
      const plan = options.orchestrator.replanVisualTakeover(
        projectId,
        planId,
        revision,
      );
      return options.flush().then(() => plan);
    },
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
      validateReplannedReferences(initial, initialPlan);
      getDirectionFinishSource(initial, initialPlan, initialStage);
      const reviewPort =
        initialPlan.visual &&
        initialStage.workItems.every(
          (item) => item.visualStep?.kind === "review",
        )
          ? options.reviewVisualWork
          : undefined;
      const archiveGuide = isVisualGuideStage(initialPlan, initialStage)
        ? options.archiveVisualGuide
        : undefined;
      const productEdit = Boolean(
        initialPlan.visual &&
        isProductFidelityPlan(initialPlan.visual.proposal) &&
        initialStage.index === 0 &&
        initialStage.workItems.length === 1 &&
        initialStage.workItems[0].visualStep?.kind === "edit",
      );
      assertVisualStageAdmission(
        initialPlan,
        initialStage,
        Boolean(reviewPort),
        productEdit,
        Boolean(archiveGuide),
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
        if (archiveGuide) {
          if (
            !decision &&
            (stage.status !== "doing" ||
              (stage.approvalGate === "plan" &&
                stage.planApprovedAt === undefined))
          )
            throw new Error("请先批准当前阶段计划。");
          await archiveGuide(
            { planId: plan.id, expectedRevision: plan.revision },
            signal,
            async (bound, item) => {
              if (read().project !== bound)
                throw new Error("画布已修改，请重新读取方案。");
              options.orchestrator.recordVisualGuide(
                {
                  planId: plan.id,
                  stageIndex: stage.index,
                  expectedRevision: plan.revision,
                  item,
                  approvePlan: Boolean(decision),
                },
                projectId,
              );
              await options.flush();
            },
          );
          return;
        }
        if (productEdit) {
          if (
            !decision &&
            (stage.status !== "doing" || stage.planApprovedAt === undefined)
          )
            throw new Error("请先在工作台批准保真编辑计划。");
          const candidate = requireUniqueProductFidelityEdit(project, plan);
          const proof = await verifyArchivedEditPixels(
            candidate.snapshot,
            candidate.candidateAssetId,
            signal,
          );
          if (
            !proof.intact ||
            proof.mutatedPixelCount !== 0 ||
            proof.maxChannelDelta !== 0
          )
            throw new Error(
              "标准图的非编辑区域发生像素变化，不能采用本次编辑结果。",
            );
          read();
          options.orchestrator.recordProductFidelityEdit(
            {
              planId: plan.id,
              stageIndex: stage.index,
              expectedRevision: plan.revision,
              taskId: candidate.task.id,
              assetId: candidate.candidateAssetId,
              approvePlan: Boolean(decision),
            },
            projectId,
          );
          await options.flush();
          return;
        }
        validateStage();
        function validateStage() {
          if (!stage.workItems.length) throw new Error("阶段没有可执行工作项");
          if (reviewPort) return;
          if (stage.workItems.some((w) => w.kind === "merge"))
            throw new Error("合成工作项需先选择真实合成工作流；本阶段尚未提交");
          if (stage.workItems.some((w) => !w.model))
            throw new Error("请为每个工作项指定已配置的真实模型，再批准执行");
          if (
            plan.visual?.replannedAt !== undefined &&
            stage.workItems.some((work) => {
              if (!work.taskId || work.status === "succeeded") return false;
              const previous = project.tasks.find(
                ({ id }) => id === work.taskId,
              );
              return (
                !previous ||
                !["succeeded", "failed", "cancelled", "partial"].includes(
                  previous.status,
                )
              );
            })
          )
            throw new Error(
              "原任务受理或结果尚未确认，请在任务列表核对供应商；本阶段未发送。",
            );
          stage.workItems.forEach(stageGenerationParameters);
        }
        let authorization: VisualBudgetAuthorization | undefined;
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
            {
              proposal: plan.visual.proposal,
              project,
              stagePlan: plan,
              stage,
              connections,
            },
            signal,
          );
          const latest = read();
          if (!confirmed) throw new Error("未确认本阶段预算，任务未发送。");
          if (typeof confirmed === "object") authorization = confirmed;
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
          async function reserveBudget(
            workId: string,
            connectionId: string,
            quotedUsd?: number,
          ) {
            const current = read();
            const entry: VisualBudgetEntry = {
              id: crypto.randomUUID(),
              stageIndex: stage.index,
              workItemId: workId,
              connectionId,
              quotedUsd,
            };
            options.orchestrator.recordVisualBudgetEntry(
              projectId,
              plan.id,
              current.plan.revision,
              entry,
            );
            await options.flush();
            read();
            return entry;
          }
          async function acceptWorkItem(work: StageWorkItem) {
            let taskId = work.taskId;
            if (taskId && work.status === "queued") {
              const existing = read();
              const old = existing.project.tasks.find((t) => t.id === taskId);
              if (!old || old.status === "unknown")
                throw new Error("原任务受理状态不明，请先核对供应商");
              const selected = getDirectionFinishSource(
                existing.project,
                existing.plan,
                stage,
              );
              if (
                selected &&
                (old.attachments.length !== 1 ||
                  old.attachments[0].assetId !== selected.node.assetId)
              )
                throw new Error("原任务参考图与选定方向不一致，请先核对。");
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
                const prior = read();
                authorization?.validate(prior.project, prior.plan, work.id);
                const retryBudget =
                  plan.visual && old.providerConnectionId
                    ? await reserveBudget(
                        work.id,
                        old.providerConnectionId,
                        authorization?.quotes.get(work.id),
                      )
                    : undefined;
                if (retryBudget) {
                  const current = read();
                  authorization?.validate(
                    current.project,
                    current.plan,
                    work.id,
                    true,
                  );
                }
                const retried = options.retryTask?.(projectId, taskId);
                if (!retried)
                  throw new Error(
                    "原任务没有安全可重试的输出，请在任务面板核对后继续",
                  );
                taskId = retried;
                if (retryBudget)
                  options.orchestrator.recordVisualBudgetEntry(
                    projectId,
                    plan.id,
                    read({ settlingReceipt: true }).plan.revision,
                    { ...retryBudget, taskId },
                  );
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
              const live = read();
              authorization?.validate(live.project, live.plan, work.id);
              const selected = getDirectionFinishSource(
                live.project,
                live.plan,
                stage,
              );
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
              function assertIsolatedDraftInput(project: CreationProject) {
                if (
                  plan.visual?.proposal.assetBindings.confirmedInputs &&
                  !selected &&
                  project.canvas.edges.some(
                    ({ target, kind }) =>
                      target === sourceId && kind !== "result",
                  )
                )
                  throw new Error(
                    "隔离试稿仅使用已确认要点。请移除生成节点上的输入连线。",
                  );
              }
              assertIsolatedDraftInput(p);
              const alreadyPresent = p.items.some(
                (item) => item.id === node.id,
              );
              if (!alreadyPresent) {
                const edges = selected
                  ? [
                      ...p.canvas.edges,
                      {
                        id: `direction-${sourceId}`,
                        source: selected.node.id,
                        target: sourceId,
                        kind: "reference" as const,
                      },
                    ]
                  : p.canvas.edges;
                options.commit({
                  ...p,
                  items: [...p.items, node],
                  canvas: { ...p.canvas, edges },
                });
              }
              if (selected) validateSelectedReference(read());
              await options.flush();
              read();
              const connectionId = connections.get(work.id);
              const budgetEntry =
                plan.visual && connectionId
                  ? await reserveBudget(
                      work.id,
                      connectionId,
                      authorization?.quotes.get(work.id),
                    )
                  : undefined;
              unsubmittedWorkId = undefined;
              const receipt = await options.generate(
                node,
                node.prompt!,
                signal,
                () => {
                  const project = options.getProject();
                  if (
                    project?.id !== projectId ||
                    project.activeChatId !== chatId
                  )
                    return "项目或聊天已切换，阶段未继续派发";
                  try {
                    const latest = read();
                    assertIsolatedDraftInput(latest.project);
                    validateReplannedReferences(latest.project, latest.plan);
                    if (selected) validateSelectedReference(latest);
                    if (options.resolveConnection(work) !== connectionId)
                      return "模型连接已变化，请重新确认。";
                    authorization?.validate(
                      latest.project,
                      latest.plan,
                      work.id,
                      Boolean(budgetEntry),
                    );
                  } catch {
                    return "项目、画布、模型或累计费用已变化，阶段未继续派发";
                  }
                },
              );
              if (!receipt.taskId) {
                unsubmittedWorkId = work.id;
                throw new Error(receipt.error ?? "任务未受理");
              }
              taskId = receipt.taskId;
              if (budgetEntry)
                options.orchestrator.recordVisualBudgetEntry(
                  projectId,
                  plan.id,
                  read({ settlingReceipt: true }).plan.revision,
                  { ...budgetEntry, taskId },
                );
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

              function validateSelectedReference(
                latest: ReturnType<typeof read>,
              ) {
                const current = getDirectionFinishSource(
                  latest.project,
                  latest.plan,
                  stage,
                );
                const incoming = latest.project.canvas.edges.filter(
                  ({ target, kind }) =>
                    target === sourceId && kind !== "result",
                );
                if (
                  !current ||
                  current.node.id !== selected?.node.id ||
                  current.node.assetId !== selected?.node.assetId ||
                  incoming.length !== 1 ||
                  incoming[0].source !== current.node.id ||
                  latest.project.items.find(({ id }) => id === sourceId)
                    ?.assetId
                )
                  throw new Error("精绘参考必须是选定方向的唯一归档图。");
              }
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
          const directions = visualDirectionRows(current.plan);
          const originalWork = current.plan.stages.flatMap(
            ({ workItems }) => workItems,
          );
          const candidates = targets.map((target, index) => ({
            ...target,
            directionBrief: directions.find(({ stepId }) =>
              originalWork.some(
                ({ id, taskId }) =>
                  id === stepId && taskId === target.sourceTaskId,
              ),
            )?.brief,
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
          let reviewRevision = current.plan.revision;
          const reports = await review(
            {
              plan: proposal,
              stagePlan: current.plan,
              candidates,
              references,
              async reserveReview(connectionId, quotedUsd) {
                const latest = read();
                if (
                  latest.plan.revision !== reviewRevision ||
                  latest.project.items !== current.project.items
                )
                  throw new Error("审核对象或画布已变化，审核未继续。");
                const entry: VisualBudgetEntry = {
                  id: crypto.randomUUID(),
                  stageIndex: stage.index,
                  workItemId: work.id,
                  connectionId,
                  quotedUsd,
                };
                reviewRevision = options.orchestrator.recordVisualBudgetEntry(
                  projectId,
                  plan.id,
                  reviewRevision,
                  entry,
                ).revision;
                await options.flush();
                read();
              },
            },
            signal,
          );
          const latest = read();
          if (
            latest.plan.revision !== reviewRevision ||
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
