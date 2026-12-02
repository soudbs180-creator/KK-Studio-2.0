import { useEffect, useRef, useState, type SetStateAction } from "react";
import {
  DEFAULT_TASK_OVERVIEW,
  type TaskOverview,
} from "../components/taskOverview";
import { useDesktopUpdate } from "../runtime/desktopUpdate";
import { type Asset } from "../domain/assets";
import { useProjectLibrary } from "../features/projects/index.ts";
import {
  projectChatView,
  type CreationProject,
  useCreationStorage,
  useAssetArchive,
  recoverInterruptedTasks,
  reconcileNativeTasks,
} from "../features/creation/index.ts";
import {
  updateProjectChatView,
  agentConnection,
} from "../features/agent/index.ts";
import { readAssetTrash } from "../runtime/assetTrashStore";
import { getGenerationProgressLabels } from "../domain/uiGovernance";
import {
  BASE_CANVAS_ITEMS,
  type CanvasCollectionItem,
} from "../domain/canvasItems";
import { useLocalWorkflows } from "../features/comfyui/index.ts";
import { useActiveProjectConversation } from "./useActiveProjectConversation.ts";
import { useStoryboardWorkflow } from "./useStoryboardWorkflow.ts";
import { useAppAgentState } from "./useAppAgentState.ts";
import { useAppSkills } from "./useAppSkills.ts";
import { useAppTaskCoordination } from "./useAppTaskCoordination.ts";
import { useHomeModelConfig } from "./useHomeModelConfig.ts";
import type { WorkbenchLayoutPorts } from "./useWorkbenchLayout.ts";

export function useWorkbenchProject(
  layout: WorkbenchLayoutPorts,
  showProjects: () => void,
) {
  const { setActive, setModal, askCloseAction, setSettingsSection, setChat } =
    layout;
  const [assets, setAssets] = useState<Asset[]>([]);
  const skillRegistry = useAppSkills();
  const assetArchive = useAssetArchive(setAssets);
  const [subjects, setSubjects] = useState<Asset[]>([]);
  const [trashedAssets, setTrashedAssets] = useState<Asset[]>(() =>
    readAssetTrash(),
  );
  const workflows = useLocalWorkflows();
  const persistence = useCreationStorage(
    recoverInterruptedTasks,
    reconcileNativeTasks,
    askCloseAction,
  );
  const { creation, creationRef, commitCreation } = persistence;
  const desktopUpdate = useDesktopUpdate(persistence.flushBeforeClose);
  const saveState = persistence.state;
  const saveStateRef = useRef(saveState);
  saveStateRef.current = saveState;
  const homeCodexStarting = useRef(false);
  const homeModelConfig = useHomeModelConfig();
  const activeProjectIdRef = useRef<string | null>(creation.activeProjectId);
  activeProjectIdRef.current = creation.activeProjectId;
  const projectLibrary = useProjectLibrary(persistence, showProjects);
  const activeProject = projectLibrary.activeProject
    ? projectChatView(projectLibrary.activeProject)
    : undefined;
  const taskScope = JSON.stringify([
    activeProject?.id,
    activeProject?.activeChatId,
  ]);
  const [taskView, setTaskView] = useState<{
    scope: string;
    overview: TaskOverview;
  }>();
  const taskOverview =
    taskView?.scope === taskScope ? taskView.overview : DEFAULT_TASK_OVERVIEW;
  function updateTaskOverview(overview: TaskOverview) {
    setTaskView({ scope: taskScope, overview });
  }
  function retrySelectedTask(taskId: string, outputIndex?: number) {
    if (!activeProject) return;
    updateTaskOverview({ ...taskOverview, taskId });
    retryTask(activeProject.id, taskId, outputIndex);
  }
  const [canvasItems, setCanvasItems] = useState<CanvasCollectionItem[]>(
    () => activeProject?.items ?? BASE_CANVAS_ITEMS,
  );
  const canvasItemsRef = useRef(canvasItems);
  canvasItemsRef.current = canvasItems;
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set());
  const [likedIds, setLikedIds] = useState<Set<string>>(() => new Set());

  function replaceCanvasItems(
    action: SetStateAction<CanvasCollectionItem[]>,
  ): CanvasCollectionItem[] {
    const next =
      typeof action === "function" ? action(canvasItemsRef.current) : action;
    canvasItemsRef.current = next;
    setCanvasItems(next);
    return next;
  }

  function updateProject(
    id: string,
    update: (project: CreationProject) => CreationProject,
  ): void {
    const current = creationRef.current;
    const next = {
      ...current,
      projects: current.projects.map((project) =>
        project.id === id ? updateProjectChatView(project, update) : project,
      ),
    };
    commitCreation(next);
  }

  const {
    cancelTask,
    queryTask,
    pauseTask,
    resumeTask,
    retryTask,
    regenerateImageTask,
    pendingApproval,
    pendingApprovalTask,
    resolveTaskApproval,
    savingResultTaskIds,
    canPauseTask,
    submitImageCommand,
    projectAgentPorts,
    submitLock,
  } = useAppTaskCoordination({
    creationRef,
    updateProject,
    commitCreation,
    persistence,
    activeProjectIdRef,
    replaceCanvasItems,
    setAssets,
    homeModelConfig,
    saveState,
    onOpenSettingsProviders: () => {
      setSettingsSection("providers");
      setModal("settings");
    },
    onNavigateToWorkspace: () => {
      setActive("workspace");
      setChat(true);
    },
  });

  const {
    conversationDisabledReason,
    selectedChat,
    conversationDraft,
    rewindMessage,
    rewindAgentMessage,
    cleanBranch,
    rewindBusy,
  } = useActiveProjectConversation(creation, saveState, activeProject, {
    getProject: () =>
      creationRef.current.projects.find(
        (p) => p.id === creationRef.current.activeProjectId,
      ),
    updateProject,
    flush: persistence.flush,
    isBusy: () =>
      agentConnection.getState().sending ||
      submitLock.current ||
      creationRef.current.projects
        .find((p) => p.id === creationRef.current.activeProjectId)
        ?.tasks.some((t) =>
          ["running", "queued", "unknown"].includes(t.status),
        ) === true,
  });
  const latestProjectTask = activeProject?.tasks.at(-1);
  const storyboardWorkflow = useStoryboardWorkflow({
    creationRef,
    updateProject,
    replaceCanvasItems,
    submit: submitImageCommand,
    cancelTask,
    flush: persistence.flush,
    disabledReason: conversationDisabledReason,
  });
  const generationProgress = getGenerationProgressLabels({
    task: latestProjectTask,
    saveState,
    resultSaving: savingResultTaskIds.has(latestProjectTask?.id ?? ""),
  });
  const [imagePreview, setImagePreview] = useState<{
    source: CanvasCollectionItem;
    title: string;
  }>();
  useEffect(() => setImagePreview(undefined), [activeProject?.id]);

  const { agentPermission, agentState, desktopAgentState } = useAppAgentState();

  useEffect(() => {
    replaceCanvasItems(activeProject?.items ?? BASE_CANVAS_ITEMS);
    setFavoriteIds(new Set(activeProject?.favoriteIds ?? []));
    setLikedIds(new Set(activeProject?.likedIds ?? []));
  }, [creation.activeProjectId, persistence.loadEpoch]);

  function updateCanvasItems(
    action: SetStateAction<CanvasCollectionItem[]>,
  ): void {
    const projectId = activeProject?.id;
    if (projectId) {
      const project = creationRef.current.projects.find(
        (project) => project.id === projectId,
      );
      if (!project) return;
      const next =
        typeof action === "function" ? action(project.items) : action;
      if (activeProjectIdRef.current === projectId) replaceCanvasItems(next);
      updateProject(projectId, (project) => ({
        ...project,
        items: next,
        updatedAt: Date.now(),
      }));
    } else if (activeProjectIdRef.current === null) replaceCanvasItems(action);
  }
  function renameCanvasItem(id: string, title: string): void {
    updateCanvasItems((current) =>
      current.map((item) =>
        item.id === id ? { ...item, title, updatedAt: Date.now() } : item,
      ),
    );
  }

  return {
    assets,
    setAssets,
    skillRegistry,
    assetArchive,
    subjects,
    setSubjects,
    trashedAssets,
    setTrashedAssets,
    workflows,
    persistence,
    creation,
    creationRef,
    commitCreation,
    desktopUpdate,
    saveState,
    saveStateRef,
    homeCodexStarting,
    homeModelConfig,
    activeProjectIdRef,
    projectLibrary,
    activeProject,
    taskOverview,
    updateTaskOverview,
    retrySelectedTask,
    canvasItems,
    favoriteIds,
    setFavoriteIds,
    likedIds,
    setLikedIds,
    replaceCanvasItems,
    updateProject,
    cancelTask,
    queryTask,
    pauseTask,
    resumeTask,
    retryTask,
    regenerateImageTask,
    pendingApproval,
    pendingApprovalTask,
    resolveTaskApproval,
    canPauseTask,
    submitImageCommand,
    projectAgentPorts,
    submitLock,
    conversationDisabledReason,
    selectedChat,
    conversationDraft,
    rewindMessage,
    rewindAgentMessage,
    cleanBranch,
    rewindBusy,
    storyboardWorkflow,
    generationProgress,
    imagePreview,
    setImagePreview,
    agentPermission,
    agentState,
    desktopAgentState,
    updateCanvasItems,
    renameCanvasItem,
  };
}
export type WorkbenchProjectPorts = ReturnType<typeof useWorkbenchProject>;
