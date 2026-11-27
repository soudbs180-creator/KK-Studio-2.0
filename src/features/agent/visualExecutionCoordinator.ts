import type { Stage, StagePlan } from "../../domain/stagePlan.ts";
import type { VisualPlanDagStep } from "../../../packages/creation-contracts/index.ts";
import {
  visualRoleForStep,
  visualRoleLabels,
} from "../../domain/visualDirectionPlanning.ts";
import { prepareVisualStagePlan } from "../../domain/visualPlanCompiler.ts";
import {
  isProductFidelityPlan,
  productConsistencySkill,
} from "./productFidelity.ts";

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

export function isVisualGuideStage(plan: StagePlan, stage: Stage): boolean {
  const proposal = plan.visual?.proposal;
  const operation = stage.workItems[0]?.visualStep;
  const skill = "visual.svg-composition-control";
  return (
    stage.approvalGate === "plan" &&
    stage.workItems.length === 1 &&
    operation?.kind === "control_prep" &&
    proposal?.toolAndModelRouting.selectedSkillIds.includes(skill) === true &&
    proposal.taskDependencies.some(
      ({ stepId, kind, skillId, requiresApprovalGate }) =>
        stepId === operation.id &&
        kind === "control_prep" &&
        skillId === skill &&
        requiresApprovalGate === "plan",
    )
  );
}

export function assertVisualStageAdmission(
  plan: StagePlan,
  stage: Stage,
  canReview = false,
  canAdoptProductEdit = false,
  canArchiveGuide = false,
): void {
  if (!plan.visual && !stage.workItems.some((work) => work.visualStep)) return;

  if (
    plan.stages.some(
      (previous) => previous.index < stage.index && previous.status !== "done",
    )
  ) {
    throw new Error("前一阶段结果尚未通过审批，请先完成前一阶段。");
  }
  let authorizedWork = stage.workItems;
  const protectedProduct =
    !!plan.visual && isProductFidelityPlan(plan.visual.proposal);
  if (plan.visual) {
    const { proposal, chatId } = plan.visual;
    const expectedStage = prepareVisualStagePlan(
      proposal,
      chatId,
      plan.createdAt,
    ).stages.find(({ index }) => index === stage.index);
    if (
      !expectedStage ||
      expectedStage.workItems.length !== stage.workItems.length
    )
      throw new Error("阶段与已审批的视觉方案不符，未发送任务。");

    for (const [index, work] of stage.workItems.entries()) {
      const expected = expectedStage.workItems[index];
      const operation = work.visualStep;
      if (
        !operation ||
        work.id !== expected.id ||
        work.kind !== expected.kind ||
        operation.id !== expected.visualStep?.id ||
        operation.kind !== expected.visualStep.kind ||
        work.dependencies.length !== expected.dependencies.length ||
        work.dependencies.some((id, i) => id !== expected.dependencies[i])
      )
        throw new Error("阶段与已审批的视觉方案不符，未发送任务。");

      const authored = proposal.taskDependencies.find(
        ({ stepId }) => stepId === operation.id,
      );
      if (!authored)
        throw new Error("阶段与已审批的视觉方案不符，未发送任务。");
      assertVisualStepRole(authored);
      if (
        authored.kind === "review" &&
        authored.skillId &&
        authored.skillId !== "visual.image-quality-assess" &&
        !(protectedProduct && authored.skillId === productConsistencySkill)
      )
        throw new Error(
          `审核技能 ${authored.skillId} 尚未接入专用能力，未发送任务。`,
        );
    }
    if (
      canArchiveGuide &&
      expectedStage.approvalGate === "plan" &&
      isVisualGuideStage(plan, stage)
    )
      return;
    authorizedWork = expectedStage.workItems;
  }
  const unsupported = authorizedWork.find(
    ({ visualStep, kind }, index) =>
      visualStep !== undefined &&
      !(canReview && visualStep.kind === "review") &&
      !(
        protectedProduct &&
        canAdoptProductEdit &&
        visualStep.kind === "edit"
      ) &&
      (visualStep.requiresAdapter ||
        stage.workItems[index].visualStep?.requiresAdapter ||
        visualStep.kind !== "generate" ||
        kind !== "image"),
  );
  if (unsupported?.visualStep) {
    throw new Error(
      `视觉步骤 ${unsupported.visualStep.id} 尚未接入专用能力，未发送任务。`,
    );
  }
}
