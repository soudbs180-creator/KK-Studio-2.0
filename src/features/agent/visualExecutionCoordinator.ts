import type { Stage, StagePlan } from "../../domain/stagePlan.ts";
import type { VisualPlanDagStep } from "../../../packages/creation-contracts/index.ts";
import {
  visualRoleForStep,
  visualRoleLabels,
} from "../../domain/visualDirectionPlanning.ts";

export function assertVisualStepRole(step: VisualPlanDagStep): void {
  const expected = visualRoleForStep[step.kind];
  if (expected !== step.role)
    throw new Error(
      `视觉步骤「${step.title}」须由${visualRoleLabels[expected]}处理。`,
    );
}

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
  if (!plan.visual && !stage.workItems.some((work) => work.visualStep)) return;

  if (
    plan.stages.some(
      (previous) => previous.index < stage.index && previous.status !== "done",
    )
  ) {
    throw new Error("前一阶段结果尚未通过审批，请先完成前一阶段。");
  }
  if (plan.visual) {
    for (const { visualStep } of stage.workItems) {
      const authored = plan.visual.proposal.taskDependencies.find(
        ({ stepId }) => stepId === visualStep?.id,
      );
      if (!authored || authored.kind !== visualStep?.kind)
        throw new Error("阶段与已审批的视觉方案不符，未发送任务。");
      assertVisualStepRole(authored);
      if (
        authored.kind === "review" &&
        authored.skillId &&
        authored.skillId !== "visual.image-quality-assess"
      )
        throw new Error(
          `审核技能 ${authored.skillId} 尚未接入专用能力，未发送任务。`,
        );
    }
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
