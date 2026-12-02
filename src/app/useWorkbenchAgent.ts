import { useAppAgentBridge } from "./useAppAgentBridge.ts";
import type { WorkbenchLayoutPorts } from "./useWorkbenchLayout.ts";
import type { WorkbenchProjectPorts } from "./useWorkbenchProject.ts";

export function useWorkbenchAgent(
  layout: WorkbenchLayoutPorts,
  project: WorkbenchProjectPorts,
) {
  const { active, modal } = layout;
  const {
    workflows,
    persistence,
    creationRef,
    saveState,
    saveStateRef,
    homeCodexStarting,
    activeProjectIdRef,
    activeProject,
    replaceCanvasItems,
    updateProject,
    cancelTask,
    retryTask,
    submitImageCommand,
    conversationDisabledReason,
    desktopAgentState,
  } = project;
  return useAppAgentBridge({
    cancelTask,
    retryTask,
    creationRef,
    activeProjectIdRef,
    updateProject,
    replaceCanvasItems,
    saveState,
    persistence,
    saveStateRef,
    homeCodexStarting,
    activeProject,
    conversationDisabledReason,
    desktopAgentState,
    submitImageCommand,
    workflows: workflows.records,
    screen: active,
    modal,
  });
}
export type WorkbenchAgentPorts = ReturnType<typeof useWorkbenchAgent>;
