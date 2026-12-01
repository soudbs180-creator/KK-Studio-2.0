import type { StagePlanActions } from "../components/TaskWorkbenchStages.tsx";
import type { useAppAgentBridge } from "./useAppAgentBridge.ts";
type Bridge = ReturnType<typeof useAppAgentBridge>;
export function workbenchStageActions(
  saveState: string,
  stageExecution: Bridge["stageExecution"],
  stageOrchestrator: Bridge["stageOrchestrator"],
  retryVisualReview: Bridge["retryVisualReview"],
  flush: () => Promise<unknown>,
): StagePlanActions {
  return {
    stageWriteDisabledReason:
      saveState === "saved" || saveState === "saving"
        ? undefined
        : "项目尚未保存成功，阶段操作暂不可用；请先处理项目恢复提示。",
    onStageDecision: async (projectId, input) => {
      if (input.gate === "plan" && input.decision === "approve") {
        await stageExecution.execute(projectId, input, input);
        return;
      }
      stageOrchestrator.decideStage(input, projectId);
      await flush();
    },
    onExecuteStage: (projectId, planId, stageIndex, expectedRevision) =>
      stageExecution.execute(projectId, {
        planId,
        stageIndex,
        expectedRevision,
      }),
    onCancelStage: (projectId) => stageExecution.cancel(projectId),
    onRetryStage: async (projectId, planId, stageIndex, revision) => {
      if (
        stageOrchestrator.getPlan(planId)?.visual?.takenOverAt !== undefined
      ) {
        await stageExecution.replan(projectId, planId, revision);
        return;
      }
      const review = retryVisualReview(projectId, planId, stageIndex, revision);
      if (review) {
        await review;
        return;
      }
      stageOrchestrator.retryStage(planId, stageIndex, revision, projectId);
      await flush();
    },
    onRequestPlanApproval: async (projectId, planId, stageIndex, revision) => {
      stageOrchestrator.requestStageApproval(
        planId,
        stageIndex,
        "plan",
        revision,
        projectId,
      );
      await flush();
    },
  };
}
