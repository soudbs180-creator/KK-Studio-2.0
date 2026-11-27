/**
 * Stage 执行计划：Agent 编排的物化状态机。
 *
 * 对齐竞品 MiniMax Design 的 Stage 状态机机制：
 *   doing → plan_review → doing | blocked；doing → result_review → done | doing。
 * 设计原则：
 *  - "doing 是框架拥有的执行信号"：只有编排器可推进状态，推进使用 CAS（携带
 *    expectedStatus），防止重复派发与越权推进；
 *  - 失败只重试失败工作项（failed/partial），不重复整段；
 *  - 简单任务不进 Plan（直接路径），只有依赖/审批场景物化为 Plan。
 *
 * 存储兼容：normalizeStagePlan 白名单重建，与 reviewWorkflow 风格一致。
 */

import { z } from "zod";
import {
  VISUAL_REVIEW_VERDICTS,
  visualReviewReportSchema,
} from "../../packages/creation-contracts/visualReview.ts";
import {
  visualPlanDagStepSchema,
  visualPlanSchema,
} from "../../packages/creation-contracts/visualPlan.ts";

export const stageStatusSchema = z.enum([
  "doing",
  "plan_review",
  "blocked",
  "result_review",
  "done",
]);
export type StageStatus = z.infer<typeof stageStatusSchema>;

/** 审批门类型：plan=执行计划审批，result=产物结果审批。 */
export const stageApprovalGateSchema = z.enum(["plan", "result"]);
export type StageApprovalGate = z.infer<typeof stageApprovalGateSchema>;

export const stageWorkItemStatusSchema = z.enum([
  "queued",
  "running",
  "partial",
  "succeeded",
  "failed",
  "cancelled",
]);
export type StageWorkItemStatus = z.infer<typeof stageWorkItemStatusSchema>;

export const stageWorkItemKindSchema = z.enum([
  "image",
  "video",
  "audio",
  "text",
  "merge",
]);
export type StageWorkItemKind = z.infer<typeof stageWorkItemKindSchema>;

const stageAssetId = z.string().regex(/^asset-[0-9a-f]{24}$/);
const visualReviewReceiptSchema = z.strictObject({
  reportId: z.string().min(1).max(120),
  originalAssetId: stageAssetId,
  candidateAssetId: stageAssetId,
  sourceTaskId: z.string().min(1).max(160),
  previousAssetId: stageAssetId.optional(),
  verdict: z.enum(VISUAL_REVIEW_VERDICTS),
});
export type StageVisualReviewReceipt = z.infer<
  typeof visualReviewReceiptSchema
>;

export const stageWorkItemSchema = z.object({
  sourceNodeId: z.string().min(1).max(160).optional(),
  taskId: z.string().min(1).max(160).optional(),
  id: z.string().min(1).max(160),
  kind: stageWorkItemKindSchema,
  /** Authored visual operation, preserved even when its media kind looks generic. */
  visualStep: z
    .strictObject({
      id: visualPlanDagStepSchema.shape.stepId,
      kind: visualPlanDagStepSchema.shape.kind,
      requiresAdapter: z.boolean(),
    })
    .optional(),
  visualReviewReceipts: z.array(visualReviewReceiptSchema).max(48).optional(),
  prompt: z.string().min(1).max(4000),
  /** 宿主结果返工时给出的执行提示词；原始 prompt 保持不变以支持同 ID 重放。 */
  reworkPrompt: z.string().min(1).max(4000).optional(),
  /** 工作项依赖：本工作项开始前须成功完成的其它工作项 id。 */
  dependencies: z.array(z.string().max(160)).max(64),
  status: stageWorkItemStatusSchema,
  model: z.string().max(120).optional(),
  /** 简化的生成参数（尺寸/时长/数量等），不承载密钥。 */
  params: z
    .record(
      z.string().max(40),
      z.union([z.string().max(200), z.number().max(1e9), z.boolean()]),
    )
    .optional(),
  error: z.string().max(500).optional(),
  /** 成功产出的本地资产 id（素材注册完成证明）。 */
  assetId: stageAssetId.optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type StageWorkItem = z.infer<typeof stageWorkItemSchema>;

export const stageSchema = z.object({
  executionMandate: z
    .object({
      id: z.string(),
      authorizedBy: z.enum(["Router", "User"]),
      allowedTools: z.array(z.string()),
      maxStepCount: z.number().int().positive(),
      issuedAt: z.string(),
      expiresAt: z.string().optional(),
      scope: z.string().optional(),
    })
    .optional(),
  index: z.number().int().min(0).max(64),
  name: z.string().max(120),
  goal: z.string().max(400),
  status: stageStatusSchema,
  workItems: z.array(stageWorkItemSchema).max(128),
  /** 仅当该阶段需要人工审批时声明；审批门在状态中体现（plan_review / result_review）。 */
  approvalGate: stageApprovalGateSchema.optional(),
  /** 计划审批由宿主通过后记录；缺失表示尚未批准。 */
  planApprovedAt: z.number().int().min(0).optional(),
  /** 阶段完成时给用户/Agent 的产物摘要（≤200 字）。 */
  resultSummary: z.string().max(500).optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type Stage = z.infer<typeof stageSchema>;

const visualBudgetEntrySchema = z.strictObject({
  id: z.string().uuid(),
  stageIndex: z.number().int().min(0).max(31),
  workItemId: z.string().min(1).max(160),
  connectionId: z.string().min(1).max(120),
  taskId: z.string().min(1).max(200).optional(),
  quotedUsd: z.number().min(0).max(1_000_000_000).optional(),
});

export const stagePlanSchema = z
  .object({
    id: z.string().min(1).max(160),
    title: z.string().min(1).max(120),
    projectId: z.string().min(1).max(160),
    createdBy: z.enum(["agent", "user"]),
    /** 每次推进递增，作为并发写入的乐观锁（UI/编排器侧校验）。 */
    revision: z.number().int().min(0),
    visual: z
      .strictObject({
        proposal: visualPlanSchema,
        chatId: z.string().min(1).max(160),
        takenOverAt: z.number().int().min(0).optional(),
        replannedAt: z.number().int().min(0).optional(),
        referenceNodes: z
          .array(
            z.strictObject({
              assetId: z.string().min(1).max(160),
              nodeId: z.string().min(1).max(160),
              revision: z.number().int().min(0).optional(),
            }),
          )
          .max(32)
          .optional(),
        budgetEntries: z.array(visualBudgetEntrySchema).max(512).optional(),
        reviewReports: z.array(visualReviewReportSchema).max(128).optional(),
        directionSelection: z
          .strictObject({
            draftStepId: visualPlanDagStepSchema.shape.stepId,
            reportId: z.string().min(1).max(120),
            candidateAssetId: stageAssetId,
          })
          .optional(),
      })
      .optional(),
    stages: z.array(stageSchema).min(1).max(32),
    createdAt: z.number(),
    updatedAt: z.number(),
  })
  .superRefine((plan, context) => {
    if (
      plan.visual &&
      (plan.visual.proposal.planId !== plan.id ||
        plan.visual.proposal.projectId !== plan.projectId)
    ) {
      context.addIssue({
        code: "custom",
        path: ["visual"],
        message: "视觉方案与项目计划身份不一致。",
      });
    }
    const stageIndexes = new Set<number>();
    const ids = new Set<string>();
    const workItems = plan.stages.flatMap((stage) => stage.workItems);
    const reports = plan.visual?.reviewReports ?? [];
    if (
      new Set(reports.map(({ reportId }) => reportId)).size !==
        reports.length ||
      reports.some(({ planId }) => planId !== plan.id)
    ) {
      context.addIssue({
        code: "custom",
        path: ["visual", "reviewReports"],
        message: "审核报告身份重复或与计划不符。",
      });
    }
    const selected = plan.visual?.directionSelection;
    if (selected) {
      const direction = plan.visual?.proposal.directionComparison;
      const draft = workItems.find(({ id }) => id === selected.draftStepId);
      const review = workItems.find(({ id }) => id === direction?.reviewStepId);
      const report = reports.find(
        ({ reportId }) => reportId === selected.reportId,
      );
      const latest = review?.visualReviewReceipts
        ?.filter(
          ({ originalAssetId, sourceTaskId }) =>
            originalAssetId === draft?.assetId &&
            sourceTaskId === draft?.taskId,
        )
        .at(-1);
      if (
        !direction?.drafts.some(
          ({ stepId }) => stepId === selected.draftStepId,
        ) ||
        !draft?.assetId ||
        !draft.taskId ||
        latest?.reportId !== selected.reportId ||
        latest?.verdict !== "approved" ||
        report?.verdict !== "approved" ||
        report.candidateAssetId !== selected.candidateAssetId ||
        latest.candidateAssetId !== selected.candidateAssetId
      ) {
        context.addIssue({
          code: "custom",
          path: ["visual", "directionSelection"],
          message: "选定方向与最新通过的报告不一致。",
        });
      }
    }
    plan.stages.forEach((stage, stageIndex) => {
      if (stage.planApprovedAt !== undefined && stage.approvalGate !== "plan")
        context.addIssue({
          code: "custom",
          path: ["stages", stageIndex, "planApprovedAt"],
          message: "只有计划审批阶段可记录计划批准时间。",
        });
      if (
        stage.status === "plan_review" &&
        (stage.approvalGate !== "plan" || stage.planApprovedAt !== undefined)
      )
        context.addIssue({
          code: "custom",
          path: ["stages", stageIndex, "status"],
          message: "计划审批状态与阶段声明不一致。",
        });
      if (
        stage.approvalGate === "plan" &&
        stage.planApprovedAt === undefined &&
        stage.workItems.some(
          (item) =>
            item.status !== "queued" &&
            !(
              plan.visual?.replannedAt !== undefined &&
              item.status === "succeeded"
            ),
        )
      )
        context.addIssue({
          code: "custom",
          path: ["stages", stageIndex, "workItems"],
          message: "计划审批前不能执行工作项。",
        });
      if (
        (stage.status === "result_review" || stage.status === "done") &&
        ((stage.approvalGate === "plan" &&
          stage.planApprovedAt === undefined) ||
          stage.workItems.some((item) => item.status !== "succeeded"))
      )
        context.addIssue({
          code: "custom",
          path: ["stages", stageIndex, "status"],
          message: "阶段完成前须通过计划审批并完成全部工作项。",
        });
      if (stageIndexes.has(stage.index)) {
        context.addIssue({
          code: "custom",
          path: ["stages", stageIndex, "index"],
          message: "阶段 index 不得重复。",
        });
      }
      stageIndexes.add(stage.index);
      stage.workItems.forEach((workItem, workIndex) => {
        if (ids.has(workItem.id)) {
          context.addIssue({
            code: "custom",
            path: ["stages", stageIndex, "workItems", workIndex, "id"],
            message: "工作项 id 不得重复。",
          });
        }
        ids.add(workItem.id);
      });
    });
    if (ids.size !== workItems.length) return;
    const indegree = new Map(workItems.map((item) => [item.id, 0]));
    const dependents = new Map(
      workItems.map((item) => [item.id, [] as string[]]),
    );
    plan.stages.forEach((stage, stageIndex) =>
      stage.workItems.forEach((item, workIndex) =>
        item.dependencies.forEach((dependency, dependencyIndex) => {
          if (!ids.has(dependency) || dependency === item.id) {
            context.addIssue({
              code: "custom",
              path: [
                "stages",
                stageIndex,
                "workItems",
                workIndex,
                "dependencies",
                dependencyIndex,
              ],
              message: "工作项依赖必须指向其它已存在的工作项。",
            });
            return;
          }
          indegree.set(item.id, indegree.get(item.id)! + 1);
          dependents.get(dependency)!.push(item.id);
        }),
      ),
    );
    const ready = [...indegree]
      .filter(([, count]) => count === 0)
      .map(([id]) => id);
    let visited = 0;
    while (ready.length) {
      const id = ready.pop()!;
      visited += 1;
      for (const dependent of dependents.get(id)!) {
        const count = indegree.get(dependent)! - 1;
        indegree.set(dependent, count);
        if (count === 0) ready.push(dependent);
      }
    }
    if (visited !== workItems.length)
      context.addIssue({
        code: "custom",
        path: ["stages"],
        message: "工作项依赖不能形成循环。",
      });
  });
export type StagePlan = z.infer<typeof stagePlanSchema>;

export interface StageInput {
  name: string;
  goal: string;
  workItems: StageWorkItem[];
  approvalGate?: StageApprovalGate;
}

export interface CreateStagePlanInput {
  id?: string;
  title: string;
  projectId: string;
  createdBy: "agent" | "user";
  stages: StageInput[];
}

export class StagePlanError extends Error {}

function now(): number {
  return Date.now();
}

/** 物化一个新 StagePlan：stages 按输入顺序编号，状态统一 doing。 */
export function createStagePlan(
  input: CreateStagePlanInput,
  stamp = now(),
): StagePlan {
  if (!input.stages.length || input.stages.length > 32)
    throw new StagePlanError("Stage 计划必须包含 1–32 个阶段。");
  const candidate = {
    id:
      input.id ??
      `plan-${stamp.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    title: input.title,
    projectId: input.projectId,
    createdBy: input.createdBy,
    revision: 0,
    stages: input.stages.map((stage, index) => ({
      index,
      name: stage.name,
      goal: stage.goal,
      status: "doing" as const,
      workItems: stage.workItems,
      approvalGate: stage.approvalGate,
      createdAt: stamp,
      updatedAt: stamp,
    })),
    createdAt: stamp,
    updatedAt: stamp,
  };
  const result = stagePlanSchema.safeParse(candidate);
  if (!result.success)
    throw new StagePlanError(
      `Stage 计划无效：${result.error.issues[0]?.path.join(".") || "plan"} ${result.error.issues[0]?.message || "校验失败"}`,
    );
  return result.data;
}

/**
 * CAS 推进阶段状态。expectedStatus 必须与当前一致，否则抛错（不写入）。
 * 合法迁移：
 *   doing → plan_review | result_review | blocked
 *   plan_review → doing（批准）| blocked（拒绝）
 *   result_review → done（批准）| doing（拒绝，返回修改）
 *   blocked → doing（修复/重试后继续）
 *   done →（终态，无迁移）
 */
export function casAdvanceStage(
  plan: StagePlan,
  stageIndex: number,
  expectedStatus: StageStatus,
  nextStatus: StageStatus,
): StagePlan {
  const stage = plan.stages.find((item) => item.index === stageIndex);
  if (!stage) throw new StagePlanError(`阶段 ${stageIndex} 不存在。`);
  if (stage.status !== expectedStatus)
    throw new StagePlanError(
      `阶段 ${stageIndex} 当前状态为 ${stage.status}，期望 ${expectedStatus}（并发冲突，未推进）。`,
    );
  const allowed: Record<string, readonly StageStatus[]> = {
    doing: ["plan_review", "result_review", "blocked"],
    plan_review: ["doing", "blocked"],
    result_review: ["done", "doing"],
    blocked: ["doing"],
    done: [],
  };
  if (!allowed[stage.status].includes(nextStatus))
    throw new StagePlanError(`不允许从 ${stage.status} 迁移到 ${nextStatus}。`);
  if (stage.status === "doing" && nextStatus === "plan_review") {
    if (stage.approvalGate !== "plan" || stage.planApprovedAt !== undefined)
      throw new StagePlanError("此阶段不需要或已通过计划审批。");
  }
  if (
    (stage.status === "doing" && nextStatus === "result_review") ||
    (stage.status === "result_review" && nextStatus === "done")
  ) {
    if (stage.approvalGate === "plan" && stage.planApprovedAt === undefined)
      throw new StagePlanError("计划审批尚未通过，不能提交结果。");
    if (stage.workItems.some((item) => item.status !== "succeeded"))
      throw new StagePlanError("工作项尚未全部成功，不能完成阶段。");
  }
  const stamp = now();
  return {
    ...plan,
    revision: plan.revision + 1,
    updatedAt: stamp,
    stages: plan.stages.map((item) =>
      item.index === stageIndex
        ? {
            ...item,
            status: nextStatus,
            planApprovedAt:
              stage.status === "plan_review" && nextStatus === "doing"
                ? stamp
                : item.planApprovedAt,
            updatedAt: stamp,
          }
        : item,
    ),
  };
}

/** 阶段当前需要哪个审批门；无审批要求或不在审批状态时返回 null。 */
export function stageApprovalGateFor(stage: Stage): StageApprovalGate | null {
  if (stage.status === "plan_review") return "plan";
  if (stage.status === "result_review") return "result";
  return null;
}

/** 当前等待人工审批的（阶段, 门）列表，供 UI 与编排器汇总。 */
export function pendingStageApprovals(
  plan: StagePlan,
): Array<{ stageIndex: number; gate: StageApprovalGate }> {
  return plan.stages
    .map((stage) => {
      const gate = stageApprovalGateFor(stage);
      return gate ? { stageIndex: stage.index, gate } : null;
    })
    .filter((entry): entry is { stageIndex: number; gate: StageApprovalGate } =>
      Boolean(entry),
    );
}

export interface StagePlanProgress {
  total: number;
  done: number;
  blocked: number;
  inFlight: number;
  pendingApprovals: number;
}

/** 计划进度汇总（不承载生成细节，供 UI/摘要）。 */
export function stagePlanProgress(plan: StagePlan): StagePlanProgress {
  const done = plan.stages.filter((stage) => stage.status === "done").length;
  const blocked = plan.stages.filter(
    (stage) => stage.status === "blocked",
  ).length;
  const inFlight = plan.stages.filter(
    (stage) => stage.status === "doing" || stage.status === "result_review",
  ).length;
  return {
    total: plan.stages.length,
    done,
    blocked,
    inFlight,
    pendingApprovals: pendingStageApprovals(plan).length,
  };
}

/** 宿主明确解除阻断时重排失败/部分成功/取消项；保留任务身份供受理核验。 */
export function retryStageWorkItems(
  plan: StagePlan,
  stageIndex: number,
): StagePlan {
  const stage = plan.stages.find((item) => item.index === stageIndex);
  if (!stage) throw new StagePlanError(`阶段 ${stageIndex} 不存在。`);
  const stamp = now();
  const workItems = stage.workItems.map((item) =>
    ["failed", "partial", "cancelled"].includes(item.status)
      ? {
          ...item,
          status: "queued" as const,
          error: undefined,
          updatedAt: stamp,
        }
      : item,
  );
  return {
    ...plan,
    revision: plan.revision + 1,
    updatedAt: stamp,
    stages: plan.stages.map((item) =>
      item.index === stageIndex
        ? { ...item, workItems, updatedAt: stamp }
        : item,
    ),
  };
}

export interface StageWorkItemCounts {
  total: number;
  succeeded: number;
  failed: number;
  partial: number;
  queued: number;
  running: number;
  cancelled: number;
}

/** 阶段工作项计数，用于 UI/摘要。 */
export function stageWorkItemCounts(stage: Stage): StageWorkItemCounts {
  const counts: StageWorkItemCounts = {
    total: stage.workItems.length,
    succeeded: 0,
    failed: 0,
    partial: 0,
    queued: 0,
    running: 0,
    cancelled: 0,
  };
  for (const item of stage.workItems) counts[item.status] += 1;
  return counts;
}

/** 单行摘要（≤120 字），供 Agent 活动行与 UI 徽标。 */
export function stagePlanSummary(plan: StagePlan): string {
  const progress = stagePlanProgress(plan);
  const first = pendingStageApprovals(plan)[0];
  const approval =
    first?.gate === "plan"
      ? ` · 等待计划审批(阶段${first.stageIndex})`
      : first?.gate === "result"
        ? ` · 等待结果审批(阶段${first.stageIndex})`
        : "";
  return `${plan.title}：${progress.done}/${progress.total} 阶段完成${approval}`;
}

/** 存储兼容：白名单重建；损坏条目返回 null（调用方丢弃，不覆盖有效快照）。 */
export function normalizeStagePlan(value: unknown): StagePlan | null {
  if (!value || typeof value !== "object") return null;
  const result = stagePlanSchema.safeParse(value);
  return result.success ? result.data : null;
}

export function normalizeStagePlans(value: unknown): StagePlan[] {
  const ids = new Set<string>();
  return Array.isArray(value)
    ? value.slice(0, 64).flatMap((entry) => {
        const plan = normalizeStagePlan(entry);
        if (!plan || ids.has(plan.id)) return [];
        ids.add(plan.id);
        return [plan];
      })
    : [];
}
