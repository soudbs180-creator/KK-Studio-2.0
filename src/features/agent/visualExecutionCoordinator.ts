import type { Stage, StagePlan } from "../../domain/stagePlan.ts";

export function assertVisualStageAdmission(
  plan: StagePlan,
  stage: Stage,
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
