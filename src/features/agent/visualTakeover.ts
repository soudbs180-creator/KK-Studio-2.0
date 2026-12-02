import type { CreationProject } from "../creation/index.ts";
import {
  stagePlanSchema,
  type StagePlan,
  type StageWorkItem,
} from "../../domain/stagePlan.ts";

type Visual = NonNullable<StagePlan["visual"]>;

export function snapshotVisualReferences(
  project: CreationProject,
  proposal: Visual["proposal"],
) {
  const assets = new Set(
    proposal.assetBindings.references.map(({ assetId }) => assetId),
  );
  if (proposal.preservedContent.sourceAssetId)
    assets.add(proposal.preservedContent.sourceAssetId);
  return [...assets].map((assetId) => {
    const matches = project.items.filter(
      (node) => node.assetId === assetId && node.kind === "image",
    );
    const node = matches.length === 1 ? matches[0] : undefined;
    if (!node) throw new Error("请在当前画布中保留唯一的方案参考原图。");
    return { assetId, nodeId: node.id, revision: node.node_rev };
  });
}

export function validateReplannedReferences(
  project: CreationProject,
  plan: StagePlan,
) {
  if (plan.visual?.replannedAt === undefined) return;
  for (const saved of plan.visual.referenceNodes ?? []) {
    const node = project.items.find(({ id }) => id === saved.nodeId);
    if (
      node?.kind !== "image" ||
      node.assetId !== saved.assetId ||
      node.node_rev !== saved.revision
    )
      throw new Error("画布参考图已变化，请恢复重排时的参考图或提交新方案。");
  }
}

export function replanAfterTakeover(
  project: CreationProject,
  plan: StagePlan,
  now = Date.now(),
): StagePlan {
  const visual = plan.visual;
  if (
    !visual ||
    visual.takenOverAt === undefined ||
    visual.chatId !== project.activeChatId
  )
    throw new Error("请回到原画布对话，选择已由人工接管的计划。");
  const referenceNodes = snapshotVisualReferences(project, visual.proposal);
  const referenceChanged =
    visual.referenceNodes !== undefined &&
    referenceNodes.some((node) => {
      const old = visual.referenceNodes?.find(
        ({ assetId }) => assetId === node.assetId,
      );
      return (
        !old || old.nodeId !== node.nodeId || old.revision !== node.revision
      );
    });
  const taskById = new Map(project.tasks.map((task) => [task.id, task]));
  const budgetEntries = [...(visual.budgetEntries ?? [])];
  const budgetTaskIds = new Set(budgetEntries.map(({ taskId }) => taskId));
  const stages = plan.stages.map((stage) => {
    const workItems = stage.workItems.map((work): StageWorkItem => {
      const recheck = referenceChanged && work.visualStep?.kind === "review";
      if (work.status === "succeeded" && !recheck) return work;
      const task = work.taskId ? taskById.get(work.taskId) : undefined;
      if (
        !work.taskId &&
        work.status === "running" &&
        work.visualStep?.kind !== "review"
      )
        throw new Error("尚未保存原任务编号，请先在任务列表核对。");
      if (
        work.taskId &&
        (!task ||
          !["succeeded", "failed", "cancelled", "partial"].includes(
            task.status,
          ))
      )
        return {
          ...work,
          status: "queued",
          error: "原任务受理或结果尚待核对，保留原任务。",
          updatedAt: now,
        };
      const archived =
        task?.status === "succeeded" &&
        task.outputs?.find(({ assetId }) => assetId)?.assetId;
      if (archived && !recheck)
        return {
          ...work,
          assetId: archived,
          status: "succeeded",
          error: undefined,
          updatedAt: now,
        };
      if (task?.status === "partial" && !recheck)
        return { ...work, status: "queued", error: undefined, updatedAt: now };
      if (task && !budgetTaskIds.has(task.id)) {
        budgetTaskIds.add(task.id);
        budgetEntries.push({
          id: crypto.randomUUID(),
          stageIndex: stage.index,
          workItemId: work.id,
          connectionId: task.providerConnectionId ?? "unbound",
          taskId: task.id,
        });
      }
      return {
        ...work,
        taskId: undefined,
        assetId: undefined,
        error: undefined,
        sourceNodeId: undefined,
        visualReviewReceipts: undefined,
        status: "queued",
        updatedAt: now,
      };
    });
    if (
      stage.status === "done" &&
      workItems.every((work, i) => work === stage.workItems[i])
    )
      return stage;
    return {
      ...stage,
      workItems,
      updatedAt: now,
      resultSummary: undefined,
      status: "doing" as const,
      planApprovedAt: undefined,
      executionMandate: undefined,
    };
  });
  const resume = stages.findIndex((stage) => stage.status !== "done");
  if (resume === -1) throw new Error("此方案各阶段已完成，无需重排。");
  stages[resume] = {
    ...stages[resume],
    status: "plan_review",
    approvalGate: "plan",
  };
  return stagePlanSchema.parse({
    ...plan,
    revision: plan.revision + 1,
    updatedAt: now,
    stages,
    visual: {
      ...visual,
      takenOverAt: undefined,
      replannedAt: now,
      referenceNodes,
      budgetEntries,
    },
  });
}
