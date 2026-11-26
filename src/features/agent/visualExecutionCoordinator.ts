import type { Stage, StagePlan } from "../../domain/stagePlan.ts";

export function assertVisualPlanScope(
  plan: StagePlan,
  chatId: string | undefined,
): void {
  if (!plan.visual) return;
  if (plan.visual.chatId !== chatId)
    throw new Error("请回到提出方案的原画布对话。");
  if (plan.visual.takenOverAt !== undefined)
    throw new Error("此方案已交还人工，请基于当前画布提出新方案。");
}

export function assertVisualStageAdmission(
  plan: StagePlan,
  stage: Stage,
  canReview = false,
): void {
  if (!stage.workItems.some((work) => work.visualStep)) return;

  if (
    plan.stages.some(
      (previous) => previous.index < stage.index && previous.status !== "done",
    )
  ) {
    throw new Error("前一阶段结果尚未通过审批，请先完成前一阶段。");
  }
  const unsupported = stage.workItems.find(
    ({ visualStep, kind }) =>
      visualStep !== undefined &&
      !(canReview && visualStep.kind === "review") &&
      (visualStep.requiresAdapter ||
        visualStep.kind !== "generate" ||
        kind !== "image"),
  );
  if (unsupported?.visualStep) {
    throw new Error(
      `视觉步骤 ${unsupported.visualStep.id} 尚未接入专用能力，未发送任务。`,
    );
  }
}
