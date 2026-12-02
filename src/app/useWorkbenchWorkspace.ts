import { useLocalProjectWorkspaces } from "./useLocalProjectWorkspaces.ts";
import { canNavigateWorkspace } from "../components/WorkspacePanel";
import { commercialGuideNodes } from "../domain/creationModel.ts";
import { useTaskWakeLock } from "./useTaskWakeLock";
import { useCanvasAgentDraft } from "./useCanvasAgentDraft.ts";
import { useAppSettings } from "./useAppSettings.ts";
import type { WorkbenchLayoutPorts } from "./useWorkbenchLayout.ts";
import type { WorkbenchProjectPorts } from "./useWorkbenchProject.ts";
import type { WorkbenchConversationActionsPorts } from "./workbenchConversationActions.ts";
import type { WorkbenchAgentPorts } from "./useWorkbenchAgent.ts";
import type { WorkbenchNavigationPorts } from "./workbenchNavigation.ts";

export function useWorkbenchWorkspace(
  layout: WorkbenchLayoutPorts,
  project: WorkbenchProjectPorts,
  drafts: WorkbenchConversationActionsPorts,
  bridge: WorkbenchAgentPorts,
  navigation: WorkbenchNavigationPorts,
) {
  const { setModal, setSettingsSection, setChat, setMobileChat } = layout;
  const {
    creation,
    creationRef,
    activeProject,
    conversationDisabledReason,
    agentState,
    updateCanvasItems,
  } = project;
  const { handleProjectDraftChange } = drafts;
  const { compileCommercialSheet } = bridge;
  const { continueMiniMax } = navigation;
  const addCanvasToAgent = useCanvasAgentDraft({
    project: activeProject,
    getProject: () =>
      creationRef.current.projects.find(
        (project) => project.id === creationRef.current.activeProjectId,
      ),
    blocked: conversationDisabledReason,
    compile: (...args) => compileCommercialSheet(...args),
    addGuides: (prefix, guides) =>
      updateCanvasItems((items) => {
        const nodes = commercialGuideNodes(prefix, guides);
        const ids = new Set(items.map((node) => node.id));
        return [...items, ...nodes.filter((node) => !ids.has(node.id))];
      }),
    onChange: handleProjectDraftChange,
    onOpen: () => {
      setChat(true);
      setMobileChat(true);
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLTextAreaElement>(
            '.conversation-panel textarea[aria-label="对话内容"]',
          )
          ?.focus(),
      );
    },
  });
  const {
    localWorkspaces,
    localWorkspacesBusy,
    localWorkspacesError,
    openLocalWorkspace,
  } = useLocalProjectWorkspaces(continueMiniMax, canNavigateWorkspace);
  useTaskWakeLock(
    agentState.sending ||
      creation.projects.some((project) =>
        project.tasks.some((task) => task.status === "running"),
      ),
  );
  useAppSettings(setSettingsSection, setModal);
  return {
    addCanvasToAgent,
    localWorkspaces,
    localWorkspacesBusy,
    localWorkspacesError,
    openLocalWorkspace,
  };
}
