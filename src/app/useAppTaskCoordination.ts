import type { CreationProject } from "../features/creation/index.ts";
import { useCommercialMasterDelivery } from "./useCommercialMasterDelivery.ts";
import { useLayerSplitDelivery } from "./useLayerSplitDelivery.ts";
import {
  isReplacement,
  publishReplacementReplies,
  useReferenceReplacementTasks,
} from "./useReferenceReplacementTasks.ts";
import {
  useImageCommandSubmission,
  useNativeTaskRecovery,
  useTaskExecution,
} from "../features/creation/index.ts";
import {
  projectAgentComposerPorts,
  submitPorts,
  type AppTaskCoordinationParams,
} from "./taskPorts.ts";

export function useAppTaskCoordination(params: AppTaskCoordinationParams) {
  const {
    creationRef,
    updateProject,
    commitCreation,
    persistence,
    activeProjectIdRef,
    replaceCanvasItems,
    setAssets,
    homeModelConfig,
    saveState,
    onOpenSettingsProviders,
    onNavigateToWorkspace,
  } = params;

  useLayerSplitDelivery(params);
  useCommercialMasterDelivery(params);

  const execution = useTaskExecution({
    creationRef,
    updateProject: (id, update) =>
      updateProject(id, (prior) =>
        publishReplacementReplies(update(prior), prior),
      ),
    commitCreation,
    persistence,
    activeProjectIdRef,
    replaceCanvasItems,
    setAssets,
    openSettingsProviders: onOpenSettingsProviders,
  });

  useNativeTaskRecovery(
    creationRef,
    execution.taskControllers,
    (next) => {
      const prior = creationRef.current;
      commitCreation({
        ...next,
        projects: next.projects.map((project) => {
          const original = prior.projects.find(
            (entry) => entry.id === project.id,
          );
          return original && original !== project
            ? publishReplacementReplies(project, original)
            : project;
        }),
      });
    },
    saveState === "saved" || saveState === "saving",
  );

  const submission = useImageCommandSubmission({
    creationRef,
    activeProjectIdRef,
    persistence,
    ...submitPorts(homeModelConfig),
    executeTask: execution.executeTask,
    cancelTask: execution.cancelTask,
    commitCreation,
    replaceCanvasItems,
    onNavigateToWorkspace,
    onOpenSettingsProviders,
  });

  const references = useReferenceReplacementTasks(
    params,
    execution,
    submission.submitLock,
  );
  return {
    ...execution,
    ...submission,
    projectAgentPorts: (project: CreationProject) =>
      projectAgentComposerPorts({
        project,
        creationRef,
        updateProject,
        ...references,
        retryTask: execution.retryTask,
      }),
    resolveTaskApproval: (approved: boolean) => {
      const task = execution.pendingApprovalTask;
      if (!approved && task && isReplacement(task) && !task.retryOfTaskId)
        references.cancelReferences(task.batchId!);
      else execution.resolveTaskApproval(approved);
    },
  };
}
