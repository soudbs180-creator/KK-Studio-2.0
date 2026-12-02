/**
 * Stage 编排器：驱动 StagePlan 状态机的宿主侧入口。
 *
 * 职责边界（对标竞品 media-agent 的 plan 工具族）：
 *  - 编排器是唯一可推进阶段状态的写入者（CAS 语义由 stagePlan.casAdvanceStage 保证）；
 *  - 计划物化到 CreationProject.stagePlans（本地持久化），UI/Agent 共享同一权威；
 *  - planTools() 暴露 MCP 风格工具面（plan_get_stage_status / plan_update_stage_state /
 *    plan_patch_stage / plan_replan），本模块只提供纯函数与描述，
 *    真正注册到 Agent MCP 服务在 BACKEND-MCP-AUTO 完成。
 *
 * 本模块不持有 Provider 凭据；所有生成仍走既有任务入口（imageTaskCommand 等）。
 */

import { z } from "zod";
import {
  visualPlanSchema,
  type VisualPlan,
} from "../../../packages/creation-contracts/visualPlan.ts";
import type { CreationProject } from "../creation/index.ts";
import type { CanvasCollectionItem } from "../../domain/canvasItems.ts";
import { prepareVisualStagePlan } from "../../domain/visualPlanCompiler.ts";
import { assertProjectVisualInputs } from "../../domain/projectVisualInputs.ts";
import { projectReviewFindingsToCanvasComments } from "../../domain/visualReviewEngine.ts";
import {
  visualReviewReportSchema,
  type VisualReviewReport,
} from "../../../packages/creation-contracts/visualReview.ts";
import {
  assertVisualPlanScope,
  assertVisualStageAdmission,
  assertVisualStepRole,
  isVisualGuideStage,
} from "./visualExecutionCoordinator.ts";
import {
  replanAfterTakeover,
  snapshotVisualReferences,
} from "./visualTakeover.ts";
import type { VisualBudgetEntry } from "../../domain/visualPlanBudget.ts";
import {
  getDirectionFinishSource,
  isDirectionReview,
  visualDirectionRows,
} from "./visualDirections.ts";
import {
  originalReviewTargets,
  visualReviewTargets,
} from "./visualReviewTargets.ts";
import {
  isProductFidelityPlan,
  requiredProductChecks,
  requireUniqueProductFidelityEdit,
  resolveProductFidelitySource,
} from "./productFidelity.ts";
import {
  StagePlanError,
  casAdvanceStage,
  createStagePlan,
  pendingStageApprovals,
  retryStageWorkItems,
  stageApprovalGateSchema,
  stagePlanSchema,
  stagePlanSummary,
  stageSchema,
  stageWorkItemKindSchema,
  stageWorkItemSchema,
  type CreateStagePlanInput,
  type StageApprovalGate,
  type StagePlan,
  type StageStatus,
  type StageWorkItemStatus,
} from "../../domain/stagePlan.ts";

export interface StageOrchestratorOptions {
  getProject(): CreationProject | undefined;
  commit(project: CreationProject): void;
}

export function nextStageWorkItem(
  plan: StagePlan,
  stageIndex: number,
  remaining: readonly string[],
) {
  const completed = new Set(
    plan.stages.flatMap((stage) =>
      stage.workItems
        .filter((item) => item.status === "succeeded")
        .map((item) => item.id),
    ),
  );
  return plan.stages
    .find((stage) => stage.index === stageIndex)
    ?.workItems.find(
      (item) =>
        remaining.includes(item.id) &&
        item.dependencies.every((id) => completed.has(id)),
    );
}

export interface StageDecisionInput {
  planId: string;
  stageIndex: number;
  expectedRevision: number;
  /** 当前待审批门，与状态校验一致（plan / result）。 */
  gate: StageApprovalGate;
  decision: "approve" | "reject";
  directionReportId?: string;
  /** 结果拒绝时需返工的工作项；省略表示本阶段全部。可同时给出修改后的 prompt。 */
  reworkItems?: Array<{ id: string; prompt?: string }>;
}

export interface StageWorkItemUpdateInput {
  sourceNodeId?: string;
  taskId?: string;
  planId: string;
  stageIndex: number;
  workItemId: string;
  expectedRevision: number;
  status: Exclude<StageWorkItemStatus, "queued">;
  assetId?: string;
  error?: string;
}

export type PlanToolName =
  | "plan_get_stage_status"
  | "plan_update_stage_state"
  | "plan_patch_stage"
  | "plan_replan";

export interface PlanTool {
  name: PlanToolName;
  description: string;
  invoke(input: Record<string, unknown>): Record<string, unknown>;
}

const STAGE_STATUSES: readonly StageStatus[] = [
  "doing",
  "plan_review",
  "blocked",
  "result_review",
  "done",
];

function assertToolRevision(
  input: Record<string, unknown>,
  current: number | null,
) {
  if (
    Object.hasOwn(input, "expectedRevision") &&
    input.expectedRevision !== current
  )
    throw new StagePlanError("ERR_REV_CONFLICT");
}

function isStageStatus(value: unknown): value is StageStatus {
  return STAGE_STATUSES.includes(value as StageStatus);
}

const planPatchInputSchema = z.object({
  id: stagePlanSchema.shape.id.optional(),
  title: stagePlanSchema.shape.title.min(1),
  stages: z
    .array(
      z.object({
        name: stageSchema.shape.name,
        goal: stageSchema.shape.goal,
        approvalGate: stageApprovalGateSchema.optional(),
        workItems: z
          .array(
            z.object({
              id: stageWorkItemSchema.shape.id,
              kind: stageWorkItemKindSchema,
              prompt: stageWorkItemSchema.shape.prompt,
              dependencies: stageWorkItemSchema.shape.dependencies.default([]),
              model: stageWorkItemSchema.shape.model,
              params: stageWorkItemSchema.shape.params,
            }),
          )
          .max(128),
      }),
    )
    .min(1)
    .max(32),
});

function planDefinition(plan: StagePlan, includeReworkPrompt = false): string {
  return JSON.stringify({
    title: plan.title,
    createdBy: plan.createdBy,
    visual: plan.visual && {
      proposal: plan.visual.proposal,
      chatId: plan.visual.chatId,
    },
    stages: plan.stages.map((stage) => ({
      name: stage.name,
      goal: stage.goal,
      approvalGate: stage.approvalGate,
      workItems: stage.workItems.map((item) => ({
        id: item.id,
        kind: item.kind,
        visualStep: item.visualStep,
        prompt: item.prompt,
        reworkPrompt: includeReworkPrompt ? item.reworkPrompt : undefined,
        dependencies: item.dependencies,
        model: item.model,
        params: item.params
          ? Object.fromEntries(
              Object.entries(item.params).sort(([left], [right]) =>
                left.localeCompare(right),
              ),
            )
          : undefined,
      })),
    })),
  });
}

function readPlan(project: CreationProject, planId: string): StagePlan {
  const plan = project.stagePlans?.find((item) => item.id === planId);
  if (!plan) throw new StagePlanError(`编排计划 ${planId} 不存在。`);
  return plan;
}

function assertRevision(plan: StagePlan, expectedRevision: number): void {
  if (
    !Number.isSafeInteger(expectedRevision) ||
    expectedRevision < 0 ||
    plan.revision !== expectedRevision
  )
    throw new StagePlanError("编排计划 revision 已变化（并发冲突，未写入）。");
}

/** 结果被拒后，使选中项及其所有下游依赖失效，避免复用旧素材或旧审批。 */
function isRejectedVisualGuide(
  plan: StagePlan,
  stage: StagePlan["stages"][number],
) {
  return (
    stage.status === "blocked" &&
    stage.workItems[0]?.status === "succeeded" &&
    isVisualGuideStage(plan, stage)
  );
}

function reworkRejectedResults(
  plan: StagePlan,
  stageIndex: number,
  requested: StageDecisionInput["reworkItems"],
): StagePlan {
  const stage = plan.stages.find((item) => item.index === stageIndex);
  if (!stage) throw new StagePlanError(`阶段 ${stageIndex} 不存在。`);
  const selections: NonNullable<StageDecisionInput["reworkItems"]> =
    requested ?? stage.workItems.map((item) => ({ id: item.id }));
  if (stage.workItems.length && !selections.length)
    throw new StagePlanError("结果拒绝时必须指定至少一个返工工作项。");
  const selected = new Set<string>();
  const revisedPrompts = new Map<string, string>();
  let requiresPlanReapproval = false;
  for (const selection of selections) {
    if (
      typeof selection?.id !== "string" ||
      !stage.workItems.some((item) => item.id === selection.id) ||
      selected.has(selection.id)
    )
      throw new StagePlanError("返工工作项必须在当前阶段且不能重复。");
    selected.add(selection.id);
    if (selection.prompt !== undefined) {
      if (!stageWorkItemSchema.shape.prompt.safeParse(selection.prompt).success)
        throw new StagePlanError("返工工作项 prompt 无效。");
      const work = stage.workItems.find((item) => item.id === selection.id)!;
      if (
        stage.approvalGate === "plan" &&
        selection.prompt !== (work.reworkPrompt ?? work.prompt)
      )
        requiresPlanReapproval = true;
      revisedPrompts.set(selection.id, selection.prompt);
    }
  }
  if (requiresPlanReapproval)
    for (const work of stage.workItems) selected.add(work.id);
  const affected = new Set(selected);
  const allItems = plan.stages.flatMap((item) => item.workItems);
  const pending = [...selected];
  while (pending.length) {
    const parent = pending.pop()!;
    for (const item of allItems) {
      if (!affected.has(item.id) && item.dependencies.includes(parent)) {
        affected.add(item.id);
        pending.push(item.id);
      }
    }
  }
  const stamp = Date.now();
  return {
    ...plan,
    updatedAt: stamp,
    stages: plan.stages.map((item) => {
      const invalidated = item.workItems.some((work) => affected.has(work.id));
      if (!invalidated && item.index !== stageIndex) return item;
      return {
        ...item,
        status:
          item.index === stageIndex && requiresPlanReapproval
            ? ("plan_review" as const)
            : item.status === "done" || item.status === "result_review"
              ? ("doing" as const)
              : item.status,
        planApprovedAt:
          item.index === stageIndex && requiresPlanReapproval
            ? undefined
            : item.planApprovedAt,
        resultSummary: undefined,
        updatedAt: stamp,
        workItems: item.workItems.map((work) =>
          affected.has(work.id)
            ? {
                ...work,
                reworkPrompt: revisedPrompts.has(work.id)
                  ? revisedPrompts.get(work.id) === work.prompt
                    ? undefined
                    : revisedPrompts.get(work.id)
                  : work.reworkPrompt,
                status: "queued" as const,
                assetId: undefined,
                visualReviewReceipts: undefined,
                taskId: undefined,
                sourceNodeId: undefined,
                error: undefined,
                updatedAt: stamp,
              }
            : work,
        ),
      };
    }),
  };
}

function failedWorkItems(plan: StagePlan): Array<{
  stageIndex: number;
  workItemId: string;
}> {
  return plan.stages.flatMap((stage) =>
    stage.workItems
      .filter((item) => item.status === "failed" || item.status === "partial")
      .map((item) => ({ stageIndex: stage.index, workItemId: item.id })),
  );
}

function replannedPlanId(plan: StagePlan): string {
  const suffix = `-replan-${plan.revision}`;
  return `${plan.id.slice(0, 160 - suffix.length)}${suffix}`;
}

/** Build a new durable plan for failed work and every dependent downstream item. */
function buildReplannedPlan(plan: StagePlan): {
  plan: StagePlan;
  affected: Set<string>;
} {
  const failed = failedWorkItems(plan);
  const affected = new Set(failed.map((item) => item.workItemId));
  const allItems = plan.stages.flatMap((stage) => stage.workItems);
  const pending = [...affected];
  while (pending.length) {
    const parent = pending.pop()!;
    for (const item of allItems) {
      if (!affected.has(item.id) && item.dependencies.includes(parent)) {
        affected.add(item.id);
        pending.push(item.id);
      }
    }
  }
  const id = replannedPlanId(plan);
  const titleSuffix = "（重排）";
  const created = createStagePlan({
    id,
    title: `${plan.title.slice(0, 120 - titleSuffix.length)}${titleSuffix}`,
    projectId: plan.projectId,
    createdBy: plan.createdBy,
    stages: plan.stages.map((stage) => ({
      name: stage.name,
      goal: stage.goal,
      approvalGate: stage.approvalGate,
      workItems: stage.workItems.map((item) =>
        stage.approvalGate === "plan"
          ? {
              ...item,
              status: "queued" as const,
              assetId: undefined,
              taskId: undefined,
              sourceNodeId: undefined,
              error: undefined,
            }
          : { ...item },
      ),
    })),
  });
  const stamp = Date.now();
  const candidate: StagePlan = {
    ...created,
    stages: created.stages.map((stage, index) => {
      const source = plan.stages[index];
      const hasAffected = source.workItems.some((item) =>
        affected.has(item.id),
      );
      const status: StageStatus = hasAffected
        ? source.approvalGate === "plan" && source.planApprovedAt === undefined
          ? "plan_review"
          : "doing"
        : source.status;
      return {
        ...stage,
        status,
        planApprovedAt: source.planApprovedAt,
        resultSummary: hasAffected ? undefined : source.resultSummary,
        updatedAt: hasAffected ? stamp : stage.updatedAt,
        workItems: stage.workItems.map((item) => {
          const sourceItem = source.workItems.find(
            (candidateItem) => candidateItem.id === item.id,
          )!;
          return affected.has(item.id)
            ? {
                ...item,
                status: "queued" as const,
                assetId: undefined,
                taskId: undefined,
                sourceNodeId: undefined,
                error: undefined,
                updatedAt: stamp,
              }
            : sourceItem;
        }),
      };
    }),
    updatedAt: stamp,
  };
  const parsed = stagePlanSchema.safeParse(candidate);
  if (!parsed.success)
    throw new StagePlanError(
      `重排计划无效：${parsed.error.issues[0]?.path.join(".") || "plan"} ${parsed.error.issues[0]?.message || "校验失败"}`,
    );
  return { plan: parsed.data, affected };
}

export function createStageOrchestrator(options: StageOrchestratorOptions) {
  const projectOrThrow = (expectedProjectId?: string) => {
    const project = options.getProject();
    if (!project) throw new StagePlanError("当前没有活动项目，无法编排。");
    if (expectedProjectId !== undefined && project.id !== expectedProjectId)
      throw new StagePlanError("项目已切换，请重新打开当前项目的阶段计划。");
    return project;
  };
  const persist = (
    project: CreationProject,
    plan: StagePlan,
    reviewComments = project.reviewComments,
  ) => {
    const result = stagePlanSchema.safeParse(plan);
    if (!result.success) throw new StagePlanError("编排计划无效，未写入项目。");
    if (result.data.projectId !== project.id)
      throw new StagePlanError("编排计划与当前项目不匹配，未写入项目。");
    const current = readPlan(project, plan.id);
    if (result.data.revision <= current.revision)
      throw new StagePlanError(
        "编排计划 revision 已变化（并发冲突，未写入）。",
      );
    options.commit({
      ...project,
      reviewComments,
      stagePlans: project.stagePlans?.map((item) =>
        item.id === plan.id ? result.data : item,
      ),
      updatedAt: Date.now(),
    });
  };

  const saveNewPlan = (
    project: CreationProject,
    plan: StagePlan,
  ): StagePlan => {
    const existing = project.stagePlans?.find((item) => item.id === plan.id);
    if (existing) {
      if (planDefinition(existing) === planDefinition(plan)) return existing;
      throw new StagePlanError(
        `编排计划 ${plan.id} 已存在且内容不同；请使用新 id 创建计划。`,
      );
    }
    if ((project.stagePlans?.length ?? 0) >= 64)
      throw new StagePlanError("编排计划已达 64 个上限，未写入项目。");
    options.commit({
      ...project,
      stagePlans: [...(project.stagePlans ?? []), plan],
      updatedAt: Date.now(),
    });
    return plan;
  };
  const upsertPlan = (input: CreateStagePlanInput): StagePlan => {
    const project = projectOrThrow();
    return saveNewPlan(
      project,
      createStagePlan({ ...input, projectId: project.id }),
    );
  };
  const proposeVisualPlan = (
    proposal: VisualPlan,
    expectedRevision: number | null,
  ): StagePlan => {
    const project = projectOrThrow(proposal.projectId);
    if (!project.activeChatId) throw new StagePlanError("请先打开画布对话。");
    if (proposal.collaborationMode === "takeover")
      throw new StagePlanError("人工接管中，请从当前画布重新提出视觉方案。");
    proposal.taskDependencies.forEach(assertVisualStepRole);
    const protectedProduct = isProductFidelityPlan(proposal)
      ? resolveProductFidelitySource(project, proposal)
      : undefined;
    if (!protectedProduct) assertProjectVisualInputs(project, proposal);
    const existing = project.stagePlans?.find(
      ({ id }) => id === proposal.planId,
    );
    if ((existing?.revision ?? null) !== expectedRevision)
      throw new StagePlanError("ERR_REV_CONFLICT");
    if (existing) assertVisualPlanScope(existing, project.activeChatId);
    const referenceIds = proposal.assetBindings.references.map(
      ({ assetId }) => assetId,
    );
    if (proposal.preservedContent.sourceAssetId)
      referenceIds.push(proposal.preservedContent.sourceAssetId);
    if (
      referenceIds.some(
        (id) => !project.items.some((item) => item.assetId === id),
      )
    )
      throw new StagePlanError("视觉参考或保护原图不在当前画布中。");
    const plan = prepareVisualStagePlan(proposal, project.activeChatId);
    if (protectedProduct) {
      plan.stages[0].goal =
        `${protectedProduct.profile.name} · 档案第 ${protectedProduct.binding.revision} 版 · 标准图 ${protectedProduct.sourceAssetId}。从原图完成局部重绘，选区避开产品保护区。`.slice(
          0,
          400,
        );
    }
    return saveNewPlan(project, plan);
  };
  const listPlans = (): StagePlan[] => projectOrThrow().stagePlans ?? [];
  const getPlan = (planId: string): StagePlan | null =>
    options.getProject()?.stagePlans?.find((item) => item.id === planId) ??
    null;
  /** 内部持久化入口：只供本模块的受控状态迁移使用。 */
  const persistPlan = (plan: StagePlan): StagePlan => {
    const project = projectOrThrow();
    persist(project, plan);
    return plan;
  };

  return {
    /** 物化计划；同 id 同定义重放保留已有进度，内容变更须使用新 id。 */
    upsertPlan,
    proposeVisualPlan,
    recordVisualGuide(
      input: {
        planId: string;
        stageIndex: number;
        expectedRevision: number;
        item: CanvasCollectionItem;
        approvePlan: boolean;
      },
      projectId: string,
    ) {
      const project = projectOrThrow(projectId);
      const plan = readPlan(project, input.planId);
      assertRevision(plan, input.expectedRevision);
      assertVisualPlanScope(plan, project.activeChatId);
      const stage = plan.stages.find(({ index }) => index === input.stageIndex);
      const { item } = input;
      if (
        !stage ||
        !isVisualGuideStage(plan, stage) ||
        stage.status !== (input.approvePlan ? "plan_review" : "doing") ||
        (stage.approvalGate === "plan" &&
          !input.approvePlan &&
          stage.planApprovedAt === undefined) ||
        stage.workItems[0].status !== "queued" ||
        item.kind !== "image" ||
        !item.referenceOnly ||
        !item.assetId
      )
        throw new StagePlanError("构图准备阶段、审批或参考图已变化，未保存。");
      assertVisualStageAdmission(plan, stage, false, false, true);
      const existing = project.items.find(({ id }) => id === item.id);
      if (
        existing &&
        (!existing.referenceOnly ||
          existing.kind !== "image" ||
          existing.assetId !== item.assetId)
      )
        throw new StagePlanError("构图示意卡片已被修改，未覆盖。");
      const approved = input.approvePlan
        ? casAdvanceStage(plan, stage.index, "plan_review", "doing")
        : plan;
      const updatedAt = Date.now();
      const next = casAdvanceStage(
        {
          ...approved,
          stages: approved.stages.map((entry) =>
            entry.index !== stage.index
              ? entry
              : {
                  ...entry,
                  resultSummary: "构图示意已归档为画布参考图，等待确认。",
                  workItems: [
                    {
                      ...entry.workItems[0],
                      assetId: item.assetId,
                      status: "succeeded",
                      updatedAt,
                    },
                  ],
                },
          ),
        },
        stage.index,
        "doing",
        "result_review",
      );
      persist(
        existing ? project : { ...project, items: [...project.items, item] },
        next,
      );
    },
    recordProductFidelityEdit(
      input: {
        planId: string;
        stageIndex: number;
        expectedRevision: number;
        taskId: string;
        assetId: string;
        approvePlan: boolean;
      },
      projectId: string,
    ) {
      const project = projectOrThrow(projectId);
      const plan = readPlan(project, input.planId);
      assertRevision(plan, input.expectedRevision);
      assertVisualPlanScope(plan, project.activeChatId);
      const stage = plan.stages.find(({ index }) => index === input.stageIndex);
      if (
        !plan.visual ||
        stage?.index !== 0 ||
        stage.status !== (input.approvePlan ? "plan_review" : "doing") ||
        (!input.approvePlan && stage.planApprovedAt === undefined) ||
        stage.workItems.length !== 1 ||
        stage.workItems[0].visualStep?.kind !== "edit" ||
        stage.workItems[0].status !== "queued"
      )
        throw new StagePlanError("保真编辑阶段或审批状态已变化，未保存。");
      const candidate = requireUniqueProductFidelityEdit(project, plan);
      if (
        candidate.task.id !== input.taskId ||
        candidate.candidateAssetId !== input.assetId
      )
        throw new StagePlanError("保真编辑结果已变化，请重新核验。");
      const approved = input.approvePlan
        ? casAdvanceStage(plan, stage.index, "plan_review", "doing")
        : plan;
      const updatedAt = Date.now();
      const next = casAdvanceStage(
        {
          ...approved,
          stages: approved.stages.map((entry) =>
            entry.index !== stage.index
              ? entry
              : {
                  ...entry,
                  resultSummary:
                    "标准原图与档案版次相符，产品保护区与掩码外像素零变化，等待确认编辑结果。",
                  workItems: entry.workItems.map((work) => ({
                    ...work,
                    taskId: input.taskId,
                    assetId: input.assetId,
                    status: "succeeded",
                    updatedAt,
                  })),
                },
          ),
        },
        stage.index,
        "doing",
        "result_review",
      );
      persist(project, next);
    },
    recordVisualReviews(input: {
      planId: string;
      stageIndex: number;
      workItemId: string;
      expectedRevision: number;
      reports: VisualReviewReport[];
      repairOnly: boolean;
    }) {
      const project = projectOrThrow();
      const plan = readPlan(project, input.planId);
      assertRevision(plan, input.expectedRevision);
      assertVisualPlanScope(plan, project.activeChatId);
      const stage = plan.stages.find(({ index }) => index === input.stageIndex);
      const item = stage?.workItems.find(({ id }) => id === input.workItemId);
      if (
        !plan.visual ||
        stage?.status !== (input.repairOnly ? "blocked" : "doing") ||
        item?.visualStep?.kind !== "review" ||
        item.status !== (input.repairOnly ? "failed" : "queued")
      )
        throw new StagePlanError("审核报告与当前工作项或候选原图不一致。");
      const targets = visualReviewTargets(
        project,
        plan,
        item,
        input.repairOnly,
      );
      const reports = input.reports.map((report) =>
        visualReviewReportSchema.parse(report),
      );
      const history = item.visualReviewReceipts ?? [];
      const archivedReports = plan.visual.reviewReports ?? [];
      const reportIds = new Set(
        archivedReports.map(({ reportId }) => reportId),
      );
      if (
        !targets.length ||
        targets.length !== reports.length ||
        reports.some(({ reportId }) => reportIds.has(reportId)) ||
        new Set([...history, ...reports].map((row) => row.reportId)).size !==
          history.length + reports.length
      )
        throw new StagePlanError("候选审核证据不完整或重复，未保存。");
      const updatedAt = Date.now();
      let reviewComments = [...(project.reviewComments ?? [])];
      const receipts = reports.map((report, index) => {
        const target = targets[index];
        const previousAssetId = target.repairTask?.imageEdit?.sourceAssetId;
        const pixelReference =
          target.productEdit?.sourceAssetId ?? previousAssetId;
        if (
          report.planId !== plan.id ||
          report.candidateAssetId !== target.candidateAssetId ||
          (pixelReference &&
            report.verdict === "approved" &&
            !report.hardChecks.some(
              (finding) =>
                finding.id === "hard.unmasked-preservation" &&
                finding.status === "passed" &&
                finding.referenceAssetId === pixelReference,
            )) ||
          (target.productEdit &&
            report.verdict === "approved" &&
            !requiredProductChecks.every((category) =>
              report.hardChecks.some(
                (check) =>
                  check.category === category && check.status === "passed",
              ),
            ))
        )
          throw new StagePlanError("审核报告与候选或返工像素证据不一致。");
        if (report.verdict === "approved" && target.repairTask) {
          const regions = target.repairTask.imageEdit!.crop.regionIds;
          reviewComments = reviewComments.map((comment) =>
            comment.status === "open" &&
            comment.assetId === previousAssetId &&
            regions.includes(`review-${comment.id}`.slice(0, 120))
              ? { ...comment, status: "done" }
              : comment,
          );
        }
        const findings = report.hardChecks.filter(
          (finding) => finding.status !== "passed",
        );
        reviewComments.push(
          ...projectReviewFindingsToCanvasComments(
            report,
            target.repairTask?.id ?? target.sourceTaskId,
            updatedAt,
          ).map((comment, findingIndex) => {
            const finding = findings[findingIndex];
            return finding.status === "failed" &&
              finding.remediation === "localized_inpaint" &&
              finding.region &&
              finding.repairInstruction
              ? { ...comment, reviewTaskId: `kvis-repair-${report.reportId}` }
              : comment;
          }),
        );
        return {
          reportId: report.reportId,
          originalAssetId: target.originalAssetId,
          candidateAssetId: report.candidateAssetId,
          sourceTaskId: target.sourceTaskId,
          previousAssetId,
          verdict: report.verdict,
        };
      });
      if (reviewComments.length > 500)
        throw new StagePlanError("当前项目的审核备注已达保存上限。");
      const allReceipts = [...history, ...receipts];
      if (allReceipts.length > 48)
        throw new StagePlanError("当前工作项已达审核记录上限，请重新规划。");
      const reviewReports = [...archivedReports, ...reports];
      if (reviewReports.length > 128)
        throw new StagePlanError("当前计划已达完整审核报告保存上限。");
      const originals = originalReviewTargets(project, plan, item);
      const latestByAsset = new Map(
        allReceipts.map((row) => [row.originalAssetId, row]),
      );
      const passed = originals.flatMap((target) => {
        const last = latestByAsset.get(target.originalAssetId);
        return last?.verdict === "approved" &&
          last.sourceTaskId === target.sourceTaskId
          ? [last]
          : [];
      });
      const failure = reports.find((row) => row.verdict !== "approved");
      const comparison = isDirectionReview(plan, stage);
      const reportMap = new Map(
        reviewReports.map((report) => [report.reportId, report]),
      );
      const approved = comparison
        ? originals.length ===
            plan.visual.proposal.directionComparison!.drafts.length &&
          originals.every((target) => {
            const receipt = latestByAsset.get(target.originalAssetId);
            return (
              receipt?.sourceTaskId === target.sourceTaskId &&
              reportMap.has(receipt.reportId)
            );
          }) &&
          passed.some(
            (receipt) =>
              reportMap.get(receipt.reportId)?.requiresHumanJudgment === false,
          )
        : !failure && passed.length === originals.length;
      const detail =
        (comparison && approved
          ? "请选择一个通过审核的方向继续。"
          : failure?.summary) ??
        (approved ? "等待结果确认。" : "其余候选仍需处理。");
      const summary = (
        originals.length > 1
          ? `独立审核：${passed.length} / ${originals.length} 通过。${detail}`
          : (failure?.summary ??
            (approved ? "独立审核通过，等待结果确认。" : detail))
      ).slice(0, 500);
      const stages = plan.stages.map((entry) =>
        entry.index !== stage.index
          ? entry
          : {
              ...entry,
              resultSummary: summary,
              updatedAt,
              workItems: entry.workItems.map((work) =>
                work.id !== item.id
                  ? work
                  : {
                      ...work,
                      status: approved
                        ? ("succeeded" as const)
                        : ("failed" as const),
                      assetId: approved
                        ? passed[0]?.candidateAssetId
                        : (failure?.candidateAssetId ?? item.assetId),
                      error: approved ? undefined : summary,
                      visualReviewReceipts: allReceipts,
                      updatedAt,
                    },
              ),
            },
      );
      persist(
        project,
        {
          ...plan,
          stages,
          visual: { ...plan.visual, reviewReports },
          updatedAt,
          revision: plan.revision + 1,
        },
        reviewComments,
      );
      return { approved, summary };
    },
    takeOverVisualPlan(projectId: string, planId: string): StagePlan {
      const project = projectOrThrow(projectId);
      const plan = readPlan(project, planId);
      assertVisualPlanScope(plan, project.activeChatId);
      if (!plan.visual) return plan;
      const updatedAt = Date.now();
      let referenceNodes = plan.visual.referenceNodes;
      if (!referenceNodes) {
        try {
          referenceNodes = snapshotVisualReferences(
            project,
            plan.visual.proposal,
          );
        } catch {
          // Takeover must remain available even after a reference was removed.
        }
      }
      const next = {
        ...plan,
        revision: plan.revision + 1,
        updatedAt,
        visual: { ...plan.visual, takenOverAt: updatedAt, referenceNodes },
      };
      persist(project, next);
      return next;
    },
    replanVisualTakeover(
      projectId: string,
      planId: string,
      revision: number,
    ): StagePlan {
      const project = projectOrThrow(projectId);
      const plan = readPlan(project, planId);
      assertRevision(plan, revision);
      if (plan.stages.some((stage) => isRejectedVisualGuide(plan, stage)))
        throw new StagePlanError(
          "构图结果已拒绝，请调整构图并提交新的视觉方案。",
        );
      const next = replanAfterTakeover(project, plan);
      persist(project, next);
      return next;
    },
    recordVisualBudgetEntry(
      projectId: string,
      planId: string,
      revision: number,
      entry: VisualBudgetEntry,
    ): StagePlan {
      const project = projectOrThrow(projectId);
      const plan = readPlan(project, planId);
      assertRevision(plan, revision);
      if (!plan.visual?.budgetEntries?.some(({ id }) => id === entry.id))
        assertVisualPlanScope(plan, project.activeChatId);
      if (
        !plan.visual ||
        !plan.stages.some(
          (stage) =>
            stage.index === entry.stageIndex &&
            stage.workItems.some(({ id }) => id === entry.workItemId),
        )
      )
        throw new StagePlanError("预算记录与方案工作项不符。");
      const entries = plan.visual.budgetEntries ?? [];
      const original = entries.find(({ id }) => id === entry.id);
      if (
        original &&
        (original.stageIndex !== entry.stageIndex ||
          original.workItemId !== entry.workItemId ||
          original.connectionId !== entry.connectionId ||
          original.quotedUsd !== entry.quotedUsd ||
          original.taskId)
      )
        throw new StagePlanError("预算记录已绑定或目标已变化。");
      const updatedAt = Date.now();
      const next = {
        ...plan,
        revision: plan.revision + 1,
        updatedAt,
        visual: {
          ...plan.visual,
          budgetEntries: original
            ? entries.map((row) => (row.id === entry.id ? entry : row))
            : [...entries, entry],
        },
      };
      persist(project, next);
      return next;
    },
    listPlans,
    getPlan,
    /** 工作项结果只允许在 doing 阶段按预期 revision 推进。 */
    updateWorkItem(input: StageWorkItemUpdateInput): StagePlan {
      const project = projectOrThrow();
      const plan = readPlan(project, input.planId);
      assertRevision(plan, input.expectedRevision);
      const stage = plan.stages.find((item) => item.index === input.stageIndex);
      if (!stage) throw new StagePlanError(`阶段 ${input.stageIndex} 不存在。`);
      if (stage.status !== "doing")
        throw new StagePlanError("阶段不在 doing 状态，不能写入工作结果。");
      if (stage.approvalGate === "plan" && stage.planApprovedAt === undefined)
        throw new StagePlanError("计划审批尚未通过，不能执行工作项。");
      const workItem = stage.workItems.find(
        (item) => item.id === input.workItemId,
      );
      if (!workItem)
        throw new StagePlanError(`工作项 ${input.workItemId} 不存在。`);
      const allowed: Record<
        StageWorkItemStatus,
        readonly StageWorkItemStatus[]
      > = {
        queued: ["running", "cancelled"],
        running: ["succeeded", "failed", "partial", "cancelled"],
        partial: [],
        succeeded: [],
        failed: [],
        cancelled: [],
      };
      if (!allowed[workItem.status].includes(input.status))
        throw new StagePlanError("工作项状态迁移无效，未写入。");
      if (input.status === "running") {
        for (const dependency of workItem.dependencies) {
          const prerequisite = plan.stages
            .flatMap((item) => item.workItems)
            .find((item) => item.id === dependency);
          if (prerequisite?.status !== "succeeded")
            throw new StagePlanError(
              `工作项依赖 ${dependency} 尚未成功，不能开始执行。`,
            );
        }
      }
      const stamp = Date.now();
      const next: StagePlan = {
        ...plan,
        revision: plan.revision + 1,
        updatedAt: stamp,
        stages: plan.stages.map((item) =>
          item.index === input.stageIndex
            ? {
                ...item,
                updatedAt: stamp,
                workItems: item.workItems.map((work) =>
                  work.id === input.workItemId
                    ? {
                        ...work,
                        status: input.status,
                        sourceNodeId: input.sourceNodeId ?? work.sourceNodeId,
                        taskId: input.taskId ?? work.taskId,
                        assetId: input.assetId ?? work.assetId,
                        error: input.error,
                        updatedAt: stamp,
                      }
                    : work,
                ),
              }
            : item,
        ),
      };
      persist(project, next);
      return next;
    },
    bindExecution(
      planId: string,
      stageIndex: number,
      revision: number,
      mandate: NonNullable<StagePlan["stages"][number]["executionMandate"]>,
    ) {
      const project = projectOrThrow(),
        plan = readPlan(project, planId);
      assertRevision(plan, revision);
      const next = {
        ...plan,
        revision: plan.revision + 1,
        stages: plan.stages.map((s) =>
          s.index === stageIndex ? { ...s, executionMandate: mandate } : s,
        ),
        updatedAt: Date.now(),
      };
      persist(project, next);
      return next;
    },
    bindWorkItemTask(
      planId: string,
      stageIndex: number,
      workItemId: string,
      revision: number,
      taskId: string,
    ) {
      const project = projectOrThrow(),
        plan = readPlan(project, planId);
      assertRevision(plan, revision);
      const stage = plan.stages.find((s) => s.index === stageIndex),
        item = stage?.workItems.find((w) => w.id === workItemId);
      const old = project.tasks.find((t) => t.id === item?.taskId),
        replacement = project.tasks.find((t) => t.id === taskId);
      const validRetry =
        old &&
        replacement?.retryOfTaskId === (old.retryOfTaskId ?? old.id) &&
        replacement.sourceItemId === item?.sourceNodeId;
      if (
        !item ||
        item.status !== "running" ||
        (item.taskId && item.taskId !== taskId && !validRetry)
      )
        throw new StagePlanError("工作项任务绑定已变化");
      const next = {
        ...plan,
        revision: plan.revision + 1,
        stages: plan.stages.map((s) =>
          s.index === stageIndex
            ? {
                ...s,
                workItems: s.workItems.map((w) =>
                  w.id === workItemId ? { ...w, taskId } : w,
                ),
              }
            : s,
        ),
        updatedAt: Date.now(),
      };
      persist(project, next);
      return next;
    },
    /** 进入审批等待：doing → plan_review / result_review（CAS）。 */
    requestStageApproval(
      planId: string,
      stageIndex: number,
      gate: StageApprovalGate,
      expectedRevision: number,
      expectedProjectId?: string,
    ): StagePlan {
      const project = projectOrThrow(expectedProjectId);
      const plan = readPlan(project, planId);
      assertRevision(plan, expectedRevision);
      const stage = plan.stages.find(({ index }) => index === stageIndex);
      if (gate === "plan" && stage)
        getDirectionFinishSource(project, plan, stage);
      const expected: "plan_review" | "result_review" =
        gate === "plan" ? "plan_review" : "result_review";
      const next = casAdvanceStage(plan, stageIndex, "doing", expected);
      persist(project, next);
      return next;
    },
    /**
     * 审批决策：
     *  - plan 门：approve → doing；reject → blocked；
     *  - result 门：approve → done；reject → doing（返回修改）。
     */
    decideStage(
      input: StageDecisionInput,
      expectedProjectId?: string,
    ): StagePlan {
      const project = projectOrThrow(expectedProjectId);
      const plan = readPlan(project, input.planId);
      assertRevision(plan, input.expectedRevision);
      assertVisualPlanScope(plan, project.activeChatId);
      const waiting: "plan_review" | "result_review" =
        input.gate === "plan" ? "plan_review" : "result_review";
      const pending = pendingStageApprovals(plan).some(
        (entry) =>
          entry.stageIndex === input.stageIndex &&
          (entry.gate === "plan" ? "plan_review" : "result_review") === waiting,
      );
      if (!pending)
        throw new StagePlanError(
          `阶段 ${input.stageIndex} 不在 ${waiting} 状态，无法审批。`,
        );
      const advanced = casAdvanceStage(
        plan,
        input.stageIndex,
        waiting,
        input.decision === "approve"
          ? waiting === "plan_review"
            ? "doing"
            : "done"
          : waiting === "plan_review"
            ? "blocked"
            : "doing",
      );
      const stage = plan.stages.find(
        ({ index }) => index === input.stageIndex,
      )!;
      const rejectsResult =
        input.gate === "result" && input.decision === "reject";
      if (rejectsResult && isVisualGuideStage(plan, stage)) {
        if (input.directionReportId !== undefined)
          throw new StagePlanError("当前操作不接受方向选择。");
        const blocked = casAdvanceStage(
          advanced,
          stage.index,
          "doing",
          "blocked",
        );
        const rejected = {
          ...blocked,
          stages: blocked.stages.map((entry) =>
            entry.index === stage.index
              ? {
                  ...entry,
                  resultSummary:
                    "构图结果已拒绝，请调整构图并提交新的视觉方案。",
                }
              : entry,
          ),
        };
        persist(project, rejected);
        return rejected;
      }
      let next = rejectsResult
        ? reworkRejectedResults(advanced, input.stageIndex, input.reworkItems)
        : advanced;
      if (
        input.decision === "approve" &&
        input.gate === "result" &&
        isDirectionReview(plan, stage)
      ) {
        const rows = visualDirectionRows(plan);
        const selected = rows.find(
          ({ report, grade }) =>
            report?.reportId === input.directionReportId && grade === "A",
        );
        if (
          rows.length < 2 ||
          rows.some(({ report }) => !report) ||
          !selected?.report ||
          !selected.assetId ||
          !project.items.some(
            ({ kind, assetId, referenceSlot }) =>
              kind === "image" &&
              assetId === selected.assetId &&
              referenceSlot !== "Mask",
          )
        )
          throw new StagePlanError(
            "请在当前画布选定一个审核通过且有归档原图的方向。",
          );
        const finish = plan.visual!.proposal.directionComparison!.finishStepId;
        const finishStage = next.stages.find(({ workItems }) =>
          workItems.some(({ visualStep }) => visualStep?.id === finish),
        );
        if (
          !finishStage ||
          finishStage.status !== "doing" ||
          finishStage.workItems.some(({ status }) => status !== "queued")
        )
          throw new StagePlanError("后续精绘的状态已变化，请重新审阅。");
        next = casAdvanceStage(next, finishStage.index, "doing", "plan_review");
        next = {
          ...next,
          visual: {
            ...next.visual!,
            directionSelection: {
              draftStepId: selected.stepId,
              candidateAssetId: selected.assetId,
              reportId: selected.report.reportId,
            },
          },
          stages: next.stages.map((entry) =>
            entry.index === finishStage.index
              ? {
                  ...entry,
                  goal: `方向 ${selected.letter} · ${selected.title}`,
                  workItems: entry.workItems.map((work) => ({
                    ...work,
                    reworkPrompt:
                      `沿用已选方向 ${selected.letter}「${selected.title}」及其归档草稿。${selected.brief}\n${work.prompt}`.slice(
                        0,
                        4000,
                      ),
                  })),
                }
              : entry,
          ),
        };
      } else if (input.directionReportId !== undefined) {
        throw new StagePlanError("当前操作不接受方向选择。");
      }
      persist(project, next);
      return next;
    },
    /** 执行中异常阻断：doing → blocked（编排器调用，非审批拒绝）。 */
    markStageBlocked(
      planId: string,
      stageIndex: number,
      expectedRevision: number,
    ): StagePlan {
      const project = projectOrThrow();
      const plan = readPlan(project, planId);
      assertRevision(plan, expectedRevision);
      const next = casAdvanceStage(plan, stageIndex, "doing", "blocked");
      persist(project, next);
      return next;
    },
    /** 解除阻断并只重试失败工作项：blocked → doing（CAS），失败项 requeue。 */
    retryStage(
      planId: string,
      stageIndex: number,
      expectedRevision: number,
      expectedProjectId?: string,
    ): StagePlan {
      const project = projectOrThrow(expectedProjectId);
      const plan = readPlan(project, planId);
      assertRevision(plan, expectedRevision);
      const stage = plan.stages.find(({ index }) => index === stageIndex);
      if (stage && isRejectedVisualGuide(plan, stage))
        throw new StagePlanError(
          "构图结果已拒绝，请调整构图并提交新的视觉方案。",
        );
      const requeued = retryStageWorkItems(plan, stageIndex);
      const next = casAdvanceStage(requeued, stageIndex, "blocked", "doing");
      persist(project, next);
      return next;
    },
    /** 结果审批通过收尾：result_review → done。 */
    completeStage(
      planId: string,
      stageIndex: number,
      expectedRevision: number,
    ): StagePlan {
      const project = projectOrThrow();
      const plan = readPlan(project, planId);
      assertRevision(plan, expectedRevision);
      const next = casAdvanceStage(plan, stageIndex, "result_review", "done");
      persist(project, next);
      return next;
    },
    /** 当前待审批摘要（UI/Agent 状态条）。 */
    approvalSummary(): Array<{
      planId: string;
      stageIndex: number;
      gate: StageApprovalGate;
      revision: number;
    }> {
      const project = options.getProject();
      if (!project?.stagePlans?.length) return [];
      return project.stagePlans.flatMap((plan) =>
        pendingStageApprovals(plan).map((entry) => ({
          planId: plan.id,
          stageIndex: entry.stageIndex,
          gate: entry.gate,
          revision: plan.revision,
        })),
      );
    },
    /** MCP 风格工具面：本 PR 提供纯函数与描述，注册到 Agent 服务在 BACKEND-MCP-AUTO。 */
    planTools(): PlanTool[] {
      const requirePlanId = (input: Record<string, unknown>) =>
        typeof input.planId === "string"
          ? input.planId
          : listPlans().at(-1)?.id;
      return [
        {
          name: "plan_get_stage_status",
          description:
            "读取当前编排计划的阶段状态与待审批项；输入 { planId? }。",
          invoke(input) {
            const planId = requirePlanId(input);
            if (!planId) return { ok: false, error: "没有编排计划。" };
            const plan = getPlan(planId);
            if (!plan) return { ok: false, error: `计划 ${planId} 不存在。` };
            return {
              ok: true,
              planId,
              revision: plan.revision,
              summary: stagePlanSummary(plan),
              stages: plan.stages.map((stage) => ({
                index: stage.index,
                name: stage.name,
                status: stage.status,
              })),
            };
          },
        },
        {
          name: "plan_update_stage_state",
          description:
            "Agent 只可报告阶段进入审批或阻断（CAS）：doing→plan_review/result_review/blocked。审批决策与解除阻断由宿主入口处理。输入 { planId, stageIndex, expectedRevision, idempotencyKey, expectedStatus, nextStatus }。",
          invoke(input) {
            const planId = String(input.planId ?? "");
            const stageIndex = Number(input.stageIndex);
            const expected = input.expectedStatus;
            const expectedRevision = input.expectedRevision;
            const next = input.nextStatus;
            if (!planId || !Number.isInteger(stageIndex))
              return { ok: false, error: "planId 与 stageIndex 必填。" };
            if (!isStageStatus(expected) || !isStageStatus(next))
              return {
                ok: false,
                error:
                  "expectedStatus/nextStatus 必须为 doing/plan_review/blocked/result_review/done。",
              };
            if (
              typeof expectedRevision !== "number" ||
              !Number.isSafeInteger(expectedRevision) ||
              expectedRevision < 0
            )
              return { ok: false, error: "expectedRevision 必须为非负整数。" };
            if (
              expected !== "doing" ||
              (next !== "plan_review" &&
                next !== "result_review" &&
                next !== "blocked")
            )
              return {
                ok: false,
                error: "Agent 不能审批或解除阻断；请使用宿主审批/重试入口。",
              };
            const plan = getPlan(planId);
            if (!plan) return { ok: false, error: `计划 ${planId} 不存在。` };
            if (plan.visual)
              return { ok: false, error: "视觉方案状态由画布任务工作台推进。" };
            if (plan.revision !== expectedRevision)
              return {
                ok: false,
                code: "ERR_REV_CONFLICT",
                error: "编排计划 revision 已变化（并发冲突，未推进）。",
              };
            try {
              const updated = casAdvanceStage(plan, stageIndex, expected, next);
              persistPlan(updated);
              return {
                ok: true,
                planId,
                revision: updated.revision,
                summary: stagePlanSummary(updated),
              };
            } catch (error) {
              return {
                ok: false,
                error: error instanceof Error ? error.message : "状态推进失败",
              };
            }
          },
        },
        {
          name: "plan_patch_stage",
          description:
            "提交设计方案到任务工作台，等待用户审阅。KVIS 输入 { visualPlan, expectedRevision, idempotencyKey }，visualPlan 使用 VisualPlan v1 且 projectId 必须是当前项目。用户要求方向比选时可用 directionComparison:{drafts:[{stepId,brief}],reviewStepId,finishStepId,draftSize?}，2 至 3 个不同独立 generate 草稿、一个依赖全部草稿的 review 和一个仅依赖 review 的 generate，设置正数预算上限。本机构图归档可独立用 control_prep 步骤，role 为 visual_designer，requiresApprovalGate 为 plan，skillId 与 selectedSkillIds 均使用 visual.svg-composition-control。通用计划使用 { id?, expectedRevision, idempotencyKey, title, stages }。新计划 expectedRevision:null，重放用当前 revision，修改请用新 id。",
          invoke(input) {
            if (Object.hasOwn(input, "visualPlan")) {
              try {
                const parsed = z
                  .strictObject({
                    visualPlan: visualPlanSchema,
                    expectedRevision: z.number().int().nonnegative().nullable(),
                    idempotencyKey: z.string().min(1).max(160),
                  })
                  .parse(input);
                const plan = proposeVisualPlan(
                  parsed.visualPlan,
                  parsed.expectedRevision,
                );
                return {
                  ok: true,
                  planId: plan.id,
                  revision: plan.revision,
                  summary: stagePlanSummary(plan),
                };
              } catch (error) {
                return {
                  ok: false,
                  ...(error instanceof Error &&
                  error.message === "ERR_REV_CONFLICT"
                    ? { code: "ERR_REV_CONFLICT" }
                    : {}),
                  error:
                    error instanceof Error ? error.message : "视觉方案写入失败",
                };
              }
            }
            const parsed = planPatchInputSchema.safeParse(input);
            if (!parsed.success) {
              const issue = parsed.error.issues[0];
              return {
                ok: false,
                error: `计划输入无效：${issue?.path.join(".") || "plan"} ${issue?.message || "校验失败"}`,
              };
            }
            try {
              const project = projectOrThrow();
              const current = parsed.data.id
                ? project.stagePlans?.find(({ id }) => id === parsed.data.id)
                : undefined;
              assertToolRevision(input, current?.revision ?? null);
              const stamp = Date.now();
              const plan = upsertPlan({
                id: parsed.data.id,
                title: parsed.data.title,
                projectId: project.id,
                createdBy: "agent",
                stages: parsed.data.stages.map((stage) => ({
                  name: stage.name,
                  goal: stage.goal,
                  approvalGate: stage.approvalGate,
                  workItems: stage.workItems.map((item) => ({
                    ...item,
                    status: "queued" as const,
                    createdAt: stamp,
                    updatedAt: stamp,
                  })),
                })),
              });
              return {
                ok: true,
                planId: plan.id,
                revision: plan.revision,
                summary: stagePlanSummary(plan),
              };
            } catch (error) {
              return {
                ok: false,
                ...(error instanceof Error &&
                error.message === "ERR_REV_CONFLICT"
                  ? { code: "ERR_REV_CONFLICT" }
                  : {}),
                error: error instanceof Error ? error.message : "计划写入失败",
              };
            }
          },
        },
        {
          name: "plan_replan",
          description:
            "根据当前计划的失败项及依赖下游创建可恢复的新计划；已成功项和原计划保持不变。输入 { planId?, expectedRevision, idempotencyKey }。",
          invoke(input) {
            const planId = requirePlanId(input);
            try {
              const project = projectOrThrow();
              const plan = planId ? readPlan(project, planId) : null;
              if (!plan) return { ok: false, error: "没有可重排的计划。" };
              if (plan.visual)
                return {
                  ok: false,
                  error: "请以当前画布重新提出带新 ID 的视觉方案。",
                };
              assertToolRevision(input, plan.revision);
              const failed = failedWorkItems(plan);
              if (!failed.length)
                return {
                  ok: true,
                  planId: plan.id,
                  replanned: false,
                  summary: stagePlanSummary(plan),
                  failedWorkItems: failed,
                };
              const generated = buildReplannedPlan(plan).plan;
              const newPlanId = replannedPlanId(plan);
              const existing = project.stagePlans?.find(
                (item) => item.id === newPlanId,
              );
              if (
                existing &&
                (existing.projectId !== project.id ||
                  planDefinition(existing, true) !==
                    planDefinition(generated, true))
              )
                throw new StagePlanError(
                  `重排计划 ID ${newPlanId} 已被其他计划占用，未写入项目。`,
                );
              let replanned = existing ?? generated;
              if (!existing) {
                const latestProject = projectOrThrow();
                const latestSource = readPlan(latestProject, plan.id);
                if (latestSource.revision !== plan.revision)
                  throw new StagePlanError(
                    "编排计划 revision 已变化（并发冲突，未写入）。",
                  );
                const raced = latestProject.stagePlans?.find(
                  (item) => item.id === newPlanId,
                );
                if (
                  raced &&
                  (raced.projectId !== latestProject.id ||
                    planDefinition(raced, true) !==
                      planDefinition(generated, true))
                )
                  throw new StagePlanError(
                    `重排计划 ID ${newPlanId} 已被其他计划占用，未写入项目。`,
                  );
                if (raced) {
                  replanned = raced;
                } else if ((latestProject.stagePlans?.length ?? 0) >= 64) {
                  throw new StagePlanError(
                    "编排计划已达 64 个上限，未写入项目。",
                  );
                } else {
                  options.commit({
                    ...latestProject,
                    stagePlans: [
                      ...(latestProject.stagePlans ?? []),
                      replanned,
                    ],
                    updatedAt: Date.now(),
                  });
                }
              }
              return {
                ok: true,
                planId: replanned.id,
                sourcePlanId: plan.id,
                replanned: true,
                summary: stagePlanSummary(replanned),
                failedWorkItems: failed,
              };
            } catch (error) {
              return {
                ok: false,
                ...(error instanceof Error &&
                error.message === "ERR_REV_CONFLICT"
                  ? { code: "ERR_REV_CONFLICT" }
                  : {}),
                error: error instanceof Error ? error.message : "计划重排失败",
              };
            }
          },
        },
      ];
    },
  };
}

export type StageOrchestrator = ReturnType<typeof createStageOrchestrator>;
