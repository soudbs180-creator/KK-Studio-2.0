import { canvasPorts } from "./app/taskPorts.ts";
import { analyzeAppProductImage } from "./app/appProductImageAnalysis.ts";
import { snapshotDesktopVisualRules } from "./app/appVisualDna.ts";
import { prepareDirectedVisualDraft } from "./domain/visualDirectionPlanning.ts";
import { storyboardAssets } from "./features/workflows/index.ts";
import { useEffect, useRef, useState, type SetStateAction } from "react";
import {
  DEFAULT_TASK_OVERVIEW,
  type TaskOverview,
} from "./components/taskOverview";
import { invoke, isTauri } from "@tauri-apps/api/core";
import "./runtime/appInfo";
import {
  DesktopUpdateContext,
  useDesktopUpdate,
} from "./runtime/desktopUpdate";
import TopBar from "./components/TopBar";
import CanvasCollectionsPanels from "./components/CanvasCollectionsPanels";
import { effectiveTags, splitCollectionTags } from "./domain/collectionTags";
import { normalizeTags, workspaceAssets, type Asset } from "./domain/assets";
import Sidebar from "./components/Sidebar";
import { useProjectLibrary } from "./features/projects/index.ts";
import { isConnectionReady } from "./domain/providerConnections.ts";
import {
  enabledModelsForConnection,
  isAutoRouting,
  resolvePickerAutoSelection,
  type ModelSelection,
} from "./features/models/index.ts";
import { homeModelSelection } from "./domain/modelSelection";
import { useSidebarLayout } from "./components/useSidebarLayout";
import Canvas from "./components/Canvas";
import ConversationPanel from "./components/ConversationPanel";
import DeferredPanelBoundary from "./components/DeferredPanelBoundary";
import Modal from "./components/Modal";
import { ProjectRecordsPanel } from "./features/projects/index.ts";
import { ModalDialog } from "./components/ui/ModalDialog";
import WorkspacePanel, {
  canNavigateWorkspace,
} from "./components/WorkspacePanel";
import CredentialRequestDialog from "./components/settings/CredentialRequestDialog.tsx";
import TaskExecutionApproval from "./components/TaskExecutionApproval";
import StartPage from "./components/StartPage";
import {
  MiniMaxExchange,
  MiniMaxSave,
  openMiniMaxWorkspace,
  type MiniMaxCanvas,
} from "./features/projects/index.ts";
import {
  applySkillInstructions,
  type SkillRecord,
} from "./features/skills/index.ts";
import {
  createProject,
  activeChat,
  projectChatView,
  emptyDraft,
  type CreationDraft,
  type CreationProject,
  type CreateProjectInput,
  type ChatItemDraft,
  sameJson,
  CanvasImageCommandContext,
  useCreationStorage,
  useAssetArchive,
  readProviderConnections,
  recoverInterruptedTasks,
  taskRetryAvailability,
  reconcileNativeTasks,
} from "./features/creation/index.ts";
import {
  updateProjectChatView,
  agentConnection,
  appendToActiveAgentDraft,
  desktopAgentLifecycle,
  clearSentPendingDraft,
  configureAgentProxy,
  prepareAgentAttachments,
  codexGenerationPrompt,
} from "./features/agent/index.ts";
import "./features/plugins/index.ts";
import { getOrCreateGlobalBridge } from "./features/extensions/index.ts";
import { CanvasMessageOrigin } from "./components/chat/CanvasMessageOrigin";
import ImageLightbox from "./components/image-edit/ImageLightbox.tsx";
import CreationStorageNotice from "./components/CreationStorageNotice";
import { createProjectCanvas } from "./domain/projectCanvas";
import { writeDesignCard } from "./domain/designCompositionWriteback.ts";
import {
  createConfirmedVisualDraft,
  projectVisualReferences,
  saveProjectProduct,
  saveProjectVisualReferences,
} from "./domain/projectVisualInputs.ts";
import { loadStoredAsset } from "./features/creation/index.ts";
import {
  readAssetTrash,
  restoreAssetFromTrash,
  softDeleteAssetToTrash,
} from "./runtime/assetTrashStore";
import {
  parseModelProvider,
  MODEL_PROVIDER_STORAGE_KEY,
} from "./domain/modelProvider";
import { getGenerationProgressLabels } from "./domain/uiGovernance";
import {
  BASE_CANVAS_ITEMS,
  removeCanvasItems,
  type CanvasCollectionItem,
} from "./domain/canvasItems";
import { readCurrentSettings } from "./domain/settings";
import { useTaskWakeLock } from "./app/useTaskWakeLock";
import { useLocalWorkflows } from "./features/comfyui/index.ts";
import "./components/assets/assets.css";
import "./components/settings/plugin-manager.css";
import "./components/settings/settings.css";
import "./styles/shortcuts.css";
import "./styles/workspace.css";
import "./styles/sidebar.css";
import "./styles/account-popup.css";
import "./styles/catalog-pages.css";
import "./styles/extensions.css";
import "./styles/conversation-panel.css";
import "./styles/model-picker.css";
import "./styles/design-surface.css";
import "./styles/interaction.css";
import "./styles/motion.css";
import "./styles/catalog.css";
import "./styles/task-workbench.css";
import "./styles/stage-workbench.css";
import "./styles/feature-parity.css";
import "./styles/responsive.css";
import "./styles/responsive-content.css";
import "./styles/composer.css";
import "./styles/tokenized-composer.css";
import "./styles/page-templates.css";
import "./styles/canvas-compare.css";
import "./styles/image-edit.css";
import "./styles/image-selection.css";
import "./styles/canvas-composer-screen.css";
import "./styles/desktop-titlebar.css";
import { useActiveProjectConversation } from "./app/useActiveProjectConversation.ts";
import "./styles/workflow-tools.css";
import "./styles/pen-workspace.css";
import "./styles/canvas-media.css";
import "./styles/compact-shell.css";
import { useStoryboardWorkflow } from "./app/useStoryboardWorkflow.ts";
import StoryboardWorkflowPanel from "./components/workflows/StoryboardWorkflowPanel.tsx";
import { useAppAgentBridge } from "./app/useAppAgentBridge.ts";
import { Button } from "./components/ui/Button.tsx";
import { useAppAgentState } from "./app/useAppAgentState.ts";
import { useCanvasAgentDraft } from "./app/useCanvasAgentDraft.ts";
import { useAppSettings } from "./app/useAppSettings.ts";
import { useAppSkills } from "./app/useAppSkills.ts";
import { useAppTaskCoordination } from "./app/useAppTaskCoordination.ts";
import { useHomeModelConfig } from "./app/useHomeModelConfig.ts";

import { ROUTES } from "../packages/creation-contracts/routeRegistry.ts";
import { resolveShellRoute } from "./app/shellRoutes.ts";
import { preloadShellRoute, shellPanels } from "./app/shellRouteLoaders.ts";

const PromptLibraryPanel = shellPanels[ROUTES.prompts.load];
const AssetPanel = shellPanels[ROUTES.assets.load];
const SettingsPanel = shellPanels[ROUTES.settings.load];
const LibraryPage = shellPanels[ROUTES.projects.load];
const CatalogPanel = shellPanels[ROUTES.search.load];
const SkillsPage = shellPanels[ROUTES.skills.load];
const ShortcutsPanel = shellPanels[ROUTES.shortcuts.load];
const InfoPanel = shellPanels[ROUTES.help.load];
const TaskWorkbench = shellPanels[ROUTES.tasks.load];

function visualDraftModels() {
  const counts = new Map<string, number>();
  for (const connection of readProviderConnections()) {
    if (!isConnectionReady(connection)) continue;
    for (const model of enabledModelsForConnection(connection)) {
      if (model.kind === "image")
        counts.set(model.id, (counts.get(model.id) ?? 0) + 1);
    }
  }
  return [...counts].filter(([, count]) => count === 1).map(([id]) => id);
}

function validateHomeCodexPreconditions(
  input: CreateProjectInput,
  submitLocked: boolean,
  saveState: string,
): string | undefined {
  if (submitLocked) return "正在开始创作，请稍候。";
  if (!["saved", "saving"].includes(saveState))
    return "请先处理项目读取或保存提示，当前未提交生成。";
  if (!input.prompt.trim() || input.prompt.length > 4000)
    return "请输入 1 至 4,000 字的创作提示词。";
  if (input.privacyMode && input.privacyMode !== "byok_local")
    return "当前隐私模式不允许 Codex 账号调用，草稿与参考图已保留。";
  if (!navigator.onLine) return "当前离线，草稿与参考图已保留。";
  const state = agentConnection.getState();
  if (state.sending || state.preparing || state.pendingApproval)
    return "请先完成或停止当前 Agent 任务，再开始新项目。";
  return undefined;
}

export default function App() {
  useEffect(() => {
    getOrCreateGlobalBridge();
  }, []);
  const [active, setActive] = useState("landing");
  const activePageRef = useRef(active);
  activePageRef.current = active;
  const [extensionView, setExtensionView] = useState<
    "skills" | "connectors" | "partners"
  >("skills");
  const [partnerProjectId, setPartnerProjectId] = useState<string | null>(null);
  const [partnerChatId, setPartnerChatId] = useState<string | null>(null);
  const [workspaceVisited, setWorkspaceVisited] = useState(false);
  useEffect(() => {
    if (active === "workspace") setWorkspaceVisited(true);
  }, [active]);
  const [recordsProjectId, setRecordsProjectId] = useState("");
  const [modal, setModalValue] = useState("");
  const [panelHost, setPanelHost] = useState<HTMLDivElement | null>(null);
  const [assetSearch, setAssetSearch] =
    useState<
      import("./components/assets/AssetPanel.types").AssetPanelProps["search"]
    >();
  const [assetDock, setAssetDock] = useState(false);
  const workspacePanel = ["settings", "assets", "search", "prompts"].includes(
    modal,
  );
  const Panel = workspacePanel ? WorkspacePanel : Modal;
  function setModal(next: string): void {
    if (canNavigateWorkspace()) setModalValue(next);
  }
  const [likesOpen, setLikesOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [activeCollection, setActiveCollection] = useState<"likes" | "tags">(
    "likes",
  );
  const [collectionActivation, setCollectionActivation] = useState({
    likes: 0,
    tags: 0,
  });
  const [settingsSection, setSettingsSection] = useState("general");
  const sidebar = useSidebarLayout();
  const chatCoversCanvas =
    sidebar.surface === "phone" ||
    (sidebar.surface === "tablet" && window.innerWidth < 960);
  const [chat, setChat] = useState(true);
  const [mobileChat, setMobileChat] = useState(false);
  const [assets, setAssets] = useState<Asset[]>([]);
  const skillRegistry = useAppSkills();
  const assetArchive = useAssetArchive(setAssets);
  const [subjects, setSubjects] = useState<Asset[]>([]);
  const [trashedAssets, setTrashedAssets] = useState<Asset[]>(() =>
    readAssetTrash(),
  );
  const workflows = useLocalWorkflows();
  type CloseAction = "minimize" | "exit" | "cancel";
  const [closeRequest, setCloseRequest] = useState<{
    finish: (action: CloseAction) => void;
  } | null>(null);
  function askCloseAction() {
    if (readCurrentSettings().keepRunningOnClose)
      return Promise.resolve<CloseAction>("minimize");
    return new Promise<CloseAction>((resolve) =>
      setCloseRequest({
        finish: (action) => {
          setCloseRequest(null);
          resolve(action);
        },
      }),
    );
  }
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
  const projectLibrary = useProjectLibrary(persistence, () => open("projects"));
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

  function readVisualInputProject(projectId: string, chatId?: string) {
    const current = creationRef.current;
    const project = current.projects.find(({ id }) => id === projectId);
    if (
      !project ||
      current.activeProjectId !== projectId ||
      !chatId ||
      project.activeChatId !== chatId
    )
      throw new Error("画布对话已切换，请重新打开设计输入。");
    return projectChatView(project);
  }

  async function assertArchivedImages(ids: string[]) {
    const images = await Promise.all([...new Set(ids)].map(loadStoredAsset));
    if (images.some((image) => !image?.mime.startsWith("image/")))
      throw new Error("参考原图缺失，请重新归档图片。");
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
  const addCanvasToAgent = useCanvasAgentDraft({
    project: activeProject,
    getProject: () =>
      creationRef.current.projects.find(
        (project) => project.id === creationRef.current.activeProjectId,
      ),
    blocked: conversationDisabledReason,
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

  function updateHomeDraft(
    draft: CreationDraft,
    changes?: Partial<CreationDraft>,
  ): void {
    const next = {
      ...creationRef.current,
      homeDraft: {
        ...(changes ? creationRef.current.homeDraft : draft),
        ...changes,
        updatedAt: Date.now(),
      },
    };
    commitCreation(next, changes);
  }
  function applySkillToHome(record: SkillRecord): string {
    const blocked = persistence.getWriteBlockReason();
    if (blocked) return blocked;
    const draft = creationRef.current.homeDraft;
    try {
      updateHomeDraft({
        ...draft,
        prompt: applySkillInstructions(draft.prompt, record),
        updatedAt: Date.now(),
      });
      return "Skill 已应用到首页草稿。";
    } catch (error) {
      console.warn("[App] Failed to apply skill to home draft:", error);
      return "应用失败：Skill 指令与当前草稿合计超过 4000 字，原草稿未改变。";
    }
  }
  function applyPartnerToHome(instructions: string): string {
    const blocked = persistence.getWriteBlockReason();
    if (blocked) return blocked;
    const project = partnerProjectId
      ? creationRef.current.projects.find(
          (item) => item.id === partnerProjectId,
        )
      : undefined;
    if (partnerProjectId && !project) return "原项目已不可用，未修改草稿。";
    if (project && creationRef.current.activeProjectId !== project.id)
      return "原项目已不是当前项目，未修改草稿。";
    if (project && (project.activeChatId ?? null) !== partnerChatId)
      return "聊天已切换，未把角色应用到其他聊天。";
    if (project) {
      // The active composer acknowledges its source; inactive Agent drafts
      // cannot receive instructions or redirect them into the API draft.
      for (const draftKey of [
        JSON.stringify([project.id, project.activeChatId ?? null]),
      ]) {
        const result = appendToActiveAgentDraft(draftKey, instructions);
        if (result.handled) {
          if (result.applied) setActive("workspace");
          return result.message;
        }
      }
    }
    const draft = project?.composerDraft ?? creationRef.current.homeDraft;
    const prompt = [draft.prompt.trim(), instructions]
      .filter(Boolean)
      .join("\n\n");
    if (prompt.length > 4000)
      return "应用失败：角色说明与草稿合计超过 4000 字，原草稿未改变。";
    if (project)
      updateProject(project.id, (current) => ({
        ...current,
        composerDraft: {
          ...current.composerDraft,
          prompt,
          updatedAt: Date.now(),
        },
        updatedAt: Date.now(),
      }));
    else updateHomeDraft({ ...draft, prompt, updatedAt: Date.now() });
    setActive(project ? "workspace" : "landing");
    return "协作角色已加入草稿，请选择本次任务的模型。";
  }
  function applySkillToProject(record: SkillRecord): string {
    const project = creationRef.current.projects.find(
      (item) => item.id === creationRef.current.activeProjectId,
    );
    if (!project) return "当前没有可应用的项目草稿。";
    try {
      updateProject(project.id, (current) => ({
        ...current,
        composerDraft: {
          ...current.composerDraft,
          prompt: applySkillInstructions(current.composerDraft.prompt, record),
          updatedAt: Date.now(),
        },
        updatedAt: Date.now(),
      }));
      return "Skill 已应用到项目草稿。";
    } catch (error) {
      console.warn("[App] Failed to apply skill to project draft:", error);
      return "应用失败：Skill 指令与当前项目草稿合计超过 4000 字，原草稿未改变。";
    }
  }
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

  const {
    runRecordAction,
    visionCaption,
    agentViewRef,
    stageOrchestrator,
    stageExecution,
    retryVisualReview,
    collaboration,
    teamRunning,
    teamApproval,
  } = useAppAgentBridge({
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
  async function executeHomeCodexProject(
    input: CreateProjectInput,
    selection: ModelSelection,
  ): Promise<string | undefined> {
    const previousProjectId = creationRef.current.activeProjectId;
    const draftAtStart = creationRef.current.homeDraft;
    const attachments = input.attachments.map((item) => ({ ...item }));
    submitLock.current = true;
    homeCodexStarting.current = true;
    try {
      codexGenerationPrompt(input.prompt, selection, input.outputCount);
      // Validate immutable originals locally before creating a project or a turn.
      await prepareAgentAttachments(attachments, {
        signal: new AbortController().signal,
      });
      if (
        activePageRef.current !== "landing" ||
        creationRef.current.activeProjectId !== previousProjectId
      )
        return "页面或项目已切换，当前未提交；首页草稿仍保留。";
      const created = createProject({
        prompt: input.prompt.trim(),
        requirementSheets: input.requirementSheets,
        model: "",
        modelSelection: selection,
        kind: "image",
        attachments,
        privacyMode: input.privacyMode,
        outputCount: input.outputCount,
      });
      // Keep an unsent Agent draft in the project if connection or send fails.
      const project = updateProjectChatView(created, () => ({
        ...created,
        composerDraft: {
          ...created.composerDraft,
          prompt: input.prompt.trim(),
          pendingAgent: true,
          conversationChannel: "codex" as const,
        },
      }));
      commitCreation({
        ...creationRef.current,
        projects: [project, ...creationRef.current.projects],
        activeProjectId: project.id,
      });
      activeProjectIdRef.current = project.id;
      const transitionToWorkspace = () => {
        if (
          creationRef.current.activeProjectId !== project.id ||
          activePageRef.current !== "landing"
        )
          return;
        activePageRef.current = "workspace";
        setActive("workspace");
        setChat(true);
        replaceCanvasItems(project.items);
      };
      if (
        typeof document !== "undefined" &&
        "startViewTransition" in document
      ) {
        const transition = (
          document as Document & {
            startViewTransition: (cb: () => void) => {
              updateCallbackDone: Promise<void>;
            };
          }
        ).startViewTransition(transitionToWorkspace);
        await transition.updateCallbackDone;
      } else {
        transitionToWorkspace();
      }
      agentConnection.syncProject();
      await persistence.flush();
      const ownsProject = () =>
        creationRef.current.activeProjectId === project.id &&
        activePageRef.current === "workspace";
      if (!ownsProject()) return "项目已切换，当前未发送；原项目草稿仍保留。";
      configureAgentProxy(
        agentConnection,
        import.meta.env.VITE_KK_AGENT_PROXY === "1",
      );
      await desktopAgentLifecycle.connect(true, project.id);
      if (!ownsProject()) return "项目已切换，当前未发送；原项目草稿仍保留。";
      const currentProject = project;
      const result = await agentConnection.sendMessage(input.prompt.trim(), {
        selection,
        outputCount: input.outputCount,
        attachments,
        canvasSource: { nodeId: project.items[0].id, kind: "image" },
        isTemporary: Boolean(
          currentProject?.activeChatId &&
          currentProject.chats?.[currentProject.activeChatId]?.isTemporary,
        ),
      });
      if (!result.ok) return result.error ?? "发送未确认，草稿仍保留。";
      updateProject(project.id, (current) =>
        clearSentPendingDraft(
          current,
          project.composerDraft,
          project.activeChatId,
        ),
      );
      if (creationRef.current.homeDraft === draftAtStart)
        updateHomeDraft(emptyDraft());
      await persistence.flush();
      return undefined;
    } catch (error) {
      return error instanceof Error
        ? error.message
        : "无法连接 Codex，草稿仍保留。";
    } finally {
      homeCodexStarting.current = false;
      submitLock.current = false;
    }
  }

  async function handleCreateProject(
    input: CreateProjectInput,
  ): Promise<string | undefined> {
    const draftSelection = homeModelSelection(input);
    const selection = isAutoRouting(draftSelection)
      ? resolvePickerAutoSelection(
          input.kind === "text" ? "chat" : "image",
          readProviderConnections(),
          agentConnection.getState().status === "connected",
        )
      : draftSelection;
    if (!selection)
      return "请在模型设置中启用对应能力的模型，或登录 CLI 账号。草稿已保留。";
    if (selection !== draftSelection)
      input = {
        ...input,
        model: selection.model,
        modelSelection: selection,
        providerConnectionId: selection.connectionId,
      };
    if (selection.source === "api")
      return submitImageCommand({
        origin: "home",
        input: {
          ...input,
          model: selection.model,
          providerConnectionId: selection.connectionId,
        },
      });
    const error = validateHomeCodexPreconditions(
      input,
      submitLock.current,
      saveStateRef.current,
    );
    if (error) return error;
    return executeHomeCodexProject(input, selection);
  }
  async function handleSendMessage(message: string): Promise<boolean | string> {
    const project = creationRef.current.projects.find(
      (project) => project.id === activeProjectIdRef.current,
    );
    if (!project) return false;
    const draft = projectChatView(project).composerDraft;
    let connectionId =
      draft.providerConnectionId ??
      (draft.modelSelection?.source === "api"
        ? draft.modelSelection.connectionId
        : undefined);
    if (project.chats && !connectionId) {
      const binding = activeChat(project)?.legacyProviderBinding as
        | {
            providerBaseUrl?: string;
            providerCredentialRef?: string;
            providerProtocol?: string;
            providerAuthMode?: string;
            providerConnectionId?: string;
          }
        | undefined;
      const matching =
        binding &&
        typeof binding.providerBaseUrl === "string" &&
        typeof binding.providerCredentialRef === "string"
          ? readProviderConnections().filter(
              (connection) =>
                connection.baseUrl === binding.providerBaseUrl &&
                connection.credentialRef === binding.providerCredentialRef &&
                (!binding.providerConnectionId ||
                  connection.id === binding.providerConnectionId) &&
                (!binding.providerProtocol ||
                  connection.protocol === binding.providerProtocol) &&
                (!binding.providerAuthMode ||
                  connection.authMode === binding.providerAuthMode),
            )
          : [];
      if (matching.length !== 1)
        return "请为当前聊天明确选择模型连接；不会借用其他聊天的账号，草稿仍保留。";
      connectionId = matching[0].id;
    }
    const error = await submitImageCommand({
      origin: "chat",
      input: {
        prompt: message,
        model: draft.model || project.model,
        providerConnectionId: connectionId,
        kind: draft.kind,
        media: draft.media,
        attachments: draft.attachments,
        imageSize: draft.kind === "image" ? draft.imageSize : undefined,
        privacyMode: draft.privacyMode,
        outputCount: draft.outputCount,
      },
    });
    return error ?? true;
  }
  function handleProjectDraftChange(
    draft: CreationDraft,
    expected?: CreationDraft,
  ): boolean {
    if (!activeProject) return false;
    const projectId = activeProject.id;
    const chatId = activeProject.activeChatId;
    const legacy = activeProject.chats === undefined && chatId === undefined;
    const legacyDraft = activeProject.composerDraft;
    let applied: CreationDraft | ChatItemDraft | undefined;
    updateProject(projectId, (project) => {
      if (legacy) {
        if (
          creationRef.current.version !== 2 ||
          project.chats !== undefined ||
          project.activeChatId !== undefined ||
          JSON.stringify(project.composerDraft) !==
            JSON.stringify(expected ?? legacyDraft)
        )
          return project;
        const composerDraft = { ...draft, updatedAt: Date.now() };
        applied = composerDraft;
        return {
          ...project,
          composerDraft,
          updatedAt: Date.now(),
        };
      }
      if (!chatId || !project.chats?.[chatId]) return project;
      const scoped = projectChatView({ ...project, activeChatId: chatId });
      if (
        expected &&
        !sameJson(
          {
            ...scoped.composerDraft,
            text:
              (scoped.composerDraft as ChatItemDraft).text ??
              scoped.composerDraft.prompt,
          },
          {
            ...expected,
            text: (expected as ChatItemDraft).text ?? expected.prompt,
          },
        )
      )
        return project;
      const updated = updateProjectChatView(scoped, (current) => ({
        ...current,
        composerDraft: { ...draft, updatedAt: Date.now() },
        updatedAt: Date.now(),
      }));
      applied = updated.chats?.[chatId]?.draft;
      return projectChatView({
        ...updated,
        activeChatId: project.activeChatId,
      });
    });
    const saved = creationRef.current.projects.find(
      ({ id }) => id === projectId,
    );
    return (
      applied !== undefined &&
      (chatId ? saved?.chats?.[chatId]?.draft : saved?.composerDraft) ===
        applied
    );
  }

  function handleProjectModelChange(
    model: string,
    selection?: ModelSelection,
  ): void {
    if (!activeProject) return;
    const updated = updateProjectChatView(activeProject, () => ({
      ...activeProject,
      composerDraft: {
        ...activeProject.composerDraft,
        model,
        kind:
          selection?.kind && selection.kind !== "unknown"
            ? selection.kind
            : activeProject.composerDraft.kind,
        modelSelection: selection ?? { source: "api", model },
        conversationChannel: "direct" as const,
        pendingAgent: undefined,
        providerConnectionId: selection?.connectionId,
        updatedAt: Date.now(),
      },
      updatedAt: Date.now(),
    }));
    commitCreation({
      ...creationRef.current,
      projects: creationRef.current.projects.map((project) =>
        project.id === updated.id ? updated : project,
      ),
    });
    replaceCanvasItems(updated.items);
  }
  function handleSelectChat(chatId: string): void {
    if (!activeProject) return;
    updateProject(activeProject.id, (proj) =>
      projectChatView({
        ...proj,
        activeChatId: chatId,
        updatedAt: Date.now(),
      }),
    );
  }

  function handleDeleteMessage(messageId: string): void {
    if (!activeProject) return;
    updateProject(activeProject.id, (project) => {
      const activeChatId = project.activeChatId;
      if (activeChatId && project.chats && project.chats[activeChatId]) {
        const chat = project.chats[activeChatId];
        return {
          ...project,
          chats: {
            ...project.chats,
            [activeChatId]: {
              ...chat,
              messages: chat.messages.filter((m) => m.id !== messageId),
              updatedAt: Date.now(),
            },
          },
          messages: project.messages.filter(
            (message) => message.id !== messageId,
          ),
          updatedAt: Date.now(),
        };
      }
      return {
        ...project,
        messages: project.messages.filter(
          (message) => message.id !== messageId,
        ),
        updatedAt: Date.now(),
      };
    });
  }
  function toggleLike(id: string): void {
    if (activeProject) {
      const next = new Set(activeProject.likedIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      setLikedIds(next);
      updateProject(activeProject.id, (project) => ({
        ...project,
        likedIds: [...next],
        updatedAt: Date.now(),
      }));
      return;
    }
    setLikedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function updateItemTags(id: string, tags: string[]): string | undefined {
    if (!activeProject) return "请选择一个本地项目，再保存标签。";
    try {
      const patch = splitCollectionTags(tags);
      const next = new Set(activeProject.favoriteIds);
      if (patch.favorite) next.add(id);
      else next.delete(id);
      setFavoriteIds(next);
      updateProject(activeProject.id, (project) => ({
        ...project,
        favoriteIds: [...next],
        items: project.items.map((item) =>
          item.id === id ? { ...item, tags: patch.tags } : item,
        ),
        updatedAt: Date.now(),
      }));
      const saved = creationRef.current.projects.find(
        (project) => project.id === activeProject.id,
      );
      if (saved) replaceCanvasItems(saved.items);
    } catch (error) {
      return error instanceof Error ? error.message : "标签未能保存，请重试。";
    }
  }
  function createTag(name: string): void {
    if (!activeProject) return;
    updateProject(activeProject.id, (project) => ({
      ...project,
      customTags: normalizeTags([...(project.customTags ?? []), name]),
      updatedAt: Date.now(),
    }));
  }
  function locate(id: string): void {
    open("workspace");
    requestAnimationFrame(() =>
      window.dispatchEvent(new CustomEvent("kk:focus-node", { detail: id })),
    );
  }
  function handleNewBlankProject(): string {
    if (!canNavigateWorkspace()) return "";
    if (saveStateRef.current !== "saved" && saveStateRef.current !== "saving") {
      projectLibrary.report("项目存储尚未就绪，请先处理保存或恢复提示。");
      return "";
    }
    const profile = parseModelProvider(
      localStorage.getItem(MODEL_PROVIDER_STORAGE_KEY),
    ).profile;
    const blank = createProject({
      prompt: "",
      model: profile.model || "kk-image-2",
      modelSelection: { source: "default", model: "", kind: "text" },
      kind: "image",
      attachments: [],
    });
    const nextProject: CreationProject = updateProjectChatView(blank, () => ({
      ...blank,
      name: "未命名项目",
      canvas: createProjectCanvas([]),
      items: [],
      messages: [],
      tasks: [],
      favoriteIds: [],
      likedIds: [],
    }));
    commitCreation({
      ...creationRef.current,
      projects: [nextProject, ...creationRef.current.projects],
      activeProjectId: nextProject.id,
    });
    replaceCanvasItems(nextProject.items);
    setActive("workspace");
    return nextProject.id;
  }
  function openSavedProject(id: string): void {
    if (!canNavigateWorkspace()) return;
    if (
      !creationRef.current.projects.some(
        (project) => project.id === id && project.trashedAt === undefined,
      )
    )
      return;
    commitCreation({ ...creationRef.current, activeProjectId: id });
    setActive("workspace");
    setModal("");
  }
  async function continueMiniMax(
    canvas: MiniMaxCanvas,
    siblings: MiniMaxCanvas[],
    resumeId?: string,
  ): Promise<void> {
    if (!["saved", "saving"].includes(saveStateRef.current))
      throw new Error("项目存储尚未就绪");
    const next = openMiniMaxWorkspace(
      creationRef.current,
      canvas,
      siblings,
      resumeId,
    );
    commitCreation(next);
    await persistence.flush();
    if (next.activeProjectId) openSavedProject(next.activeProjectId);
  }
  const [localWorkspaces, setLocalWorkspaces] = useState<
    Array<{ name: string; path: string; updatedAt?: number; cover?: string }>
  >([]);
  const [localWorkspacesBusy, setLocalWorkspacesBusy] = useState(false);
  const [localWorkspacesError, setLocalWorkspacesError] = useState("");
  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    invoke<
      Array<{ name: string; path: string; updatedAt?: number; cover?: string }>
    >("minimax_workspaces")
      .then((rows) => {
        if (alive) setLocalWorkspaces(rows);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  async function openLocalWorkspace(
    mode: "directory" | "archive" | "known" = "directory",
    knownPath?: string,
  ): Promise<void> {
    if (!canNavigateWorkspace()) return;
    if (!isTauri() || localWorkspacesBusy) return;
    setLocalWorkspacesBusy(true);
    setLocalWorkspacesError("");
    try {
      const canvases = await invoke<MiniMaxCanvas[]>("minimax_open", {
        mode,
        knownPath: knownPath ?? null,
        date: new Date().toISOString(),
      });
      if (!canvases.length) {
        setLocalWorkspacesError("所选目录中没有可打开的项目。");
        return;
      }
      await continueMiniMax(canvases[0], canvases);
    } catch (error) {
      setLocalWorkspacesError(
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setLocalWorkspacesBusy(false);
    }
  }
  useTaskWakeLock(
    agentState.sending ||
      creation.projects.some((project) =>
        project.tasks.some((task) => task.status === "running"),
      ),
  );
  useAppSettings(setSettingsSection, setModal);
  function openSkillsView(requestedView: string | undefined): void {
    setPartnerChatId(
      active === "workspace"
        ? (creationRef.current.projects.find(
            (project) => project.id === creationRef.current.activeProjectId,
          )?.activeChatId ?? null)
        : null,
    );
    setPartnerProjectId(
      active === "workspace" ? creationRef.current.activeProjectId : null,
    );
    setExtensionView(
      requestedView === "partners"
        ? "partners"
        : requestedView === "connectors"
          ? "connectors"
          : "skills",
    );
    setActive("skills");
    setModal("");
  }

  function openChatView(createMissingProject: boolean): void {
    if (modal === "settings" && active === "workspace" && !chatCoversCanvas) {
      setChat((visible) => !visible);
      return;
    }
    if (modal) {
      setModal("");
      setChat(true);
      setMobileChat(sidebar.narrow);
      return;
    }
    if (active === "workspace" && chat && (!sidebar.narrow || mobileChat)) {
      setChat(false);
      setMobileChat(false);
      return;
    }
    if (
      createMissingProject &&
      !creationRef.current.projects.some(
        (project) => project.id === activeProjectIdRef.current,
      )
    ) {
      handleNewBlankProject();
    } else {
      setActive("workspace");
    }
    setChat(true);
    setMobileChat(sidebar.narrow);
    setModal("");
  }

  function openCollectionView(
    view: string,
    createMissingProject: boolean,
  ): void {
    if (createMissingProject && !activeProject) {
      handleNewBlankProject();
    } else {
      setActive("workspace");
    }
    if (view === "likes") setLikesOpen(true);
    else setTagsOpen(true);
    const id = view === "likes" ? "likes" : "tags";
    setActiveCollection(id);
    setCollectionActivation((current) => ({
      ...current,
      [id]: current[id] + 1,
    }));
    setModal("");
  }

  function open(view: string, search?: typeof assetSearch): void {
    if (!canNavigateWorkspace()) return;
    setAssetSearch(search);
    setAssetDock(false);
    const { route, detail } = resolveShellRoute(view);
    if (route.preloadId)
      void preloadShellRoute(route.preloadId).catch(() => {});
    const createMissingProject = route.requires === "projectOrCreate";
    switch (route.routeId) {
      case "skills":
        openSkillsView(detail);
        return;
      case "new-project":
        handleNewBlankProject();
        return;
      case "chat":
        openChatView(createMissingProject);
        return;
      case "likes":
      case "tags":
        openCollectionView(route.routeId, createMissingProject);
        return;
      case "settings":
        setSettingsSection(detail || "");
        break;
    }
    if (route.shell === "page") {
      setMobileChat(false);
      setActive(route.routeId);
      setModal("");
    } else {
      setModal(route.routeId);
    }
  }
  function add(items: Asset[], subject: boolean): void {
    (subject ? setSubjects : setAssets)((current) => {
      return Array.from(
        new Map([...current, ...items].map((item) => [item.id, item])).values(),
      );
    });
    if (!subject && activeProject) {
      const imported = items.filter(
        (item) => item.type === "image" && item.src,
      );
      if (!imported.length) return;
      function addReferences(current: CreationProject["attachments"]) {
        const entries = new Map(current.map((ref) => [ref.id, ref]));
        for (const item of imported) {
          entries.delete(item.id);
          entries.set(item.id, {
            id: item.id,
            assetId: item.id.startsWith("asset-") ? item.id : undefined,
            name: item.name,
            mime: "image/*",
            size: 0,
            dataUrl: item.src,
          });
        }
        return Array.from(entries.values()).slice(-4);
      }
      updateProject(activeProject.id, (project) => ({
        ...project,
        projectAssetRefs: [
          ...new Map(
            [
              ...(project.projectAssetRefs ?? []),
              ...imported
                .filter((item) => item.sha256)
                .map((item) => ({
                  id: item.id,
                  name: item.name,
                  type: "image" as const,
                })),
            ].map((ref) => [ref.id, ref]),
          ).values(),
        ],
        attachments: addReferences(project.attachments),
        composerDraft: {
          ...project.composerDraft,
          attachments: addReferences(project.composerDraft.attachments),
          updatedAt: Date.now(),
        },
        updatedAt: Date.now(),
      }));
    }
  }

  return (
    <DesktopUpdateContext.Provider value={desktopUpdate}>
      <CanvasMessageOrigin.Provider
        value={
          activeProject
            ? { projectId: activeProject.id, items: canvasItems, locate }
            : null
        }
      >
        <div
          className="app"
          data-design-surface="desktop"
          data-responsive-surface={sidebar.surface}
          data-compact-layout={sidebar.compact}
          data-host={isTauri() ? "desktop" : "web"}
          data-runtime-entry="src/main.tsx"
          data-runtime-mode={import.meta.env.MODE}
          data-ui-source="pen-final"
        >
          {isTauri() && (
            <TopBar
              onOpen={open}
              onToggleSidebar={sidebar.toggle}
              onToggleChat={() => open("chat")}
              newWindowDisabledReason="此桌面只使用一个工作台。"
              newChatDisabledReason="多聊天隔离尚未完成，暂不可新建聊天。"
              newTempChatDisabledReason="临时聊天的历史与记忆隔离尚未完成，暂不可用。"
            />
          )}
          <div className="app-body">
            {sidebar.narrow && !sidebar.collapsed && (
              <div className="sidebar-scrim" aria-hidden="true" />
            )}
            <Sidebar
              active={
                modal === "settings"
                  ? "settings"
                  : modal === "assets"
                    ? "assets"
                    : modal === "tasks"
                      ? "tasks"
                      : sidebar.compact &&
                          active === "workspace" &&
                          mobileChat &&
                          chat
                        ? "chat"
                        : active
              }
              onNavigate={open}
              onOpenLocalProject={() => void openLocalWorkspace()}
              localProjectsAvailable={isTauri()}
              collapsed={sidebar.collapsed}
              narrow={sidebar.narrow}
              phone={sidebar.surface === "phone"}
              compact={sidebar.compact}
              workspacePanelOpen={workspacePanel}
              onCollapse={sidebar.toggle}
              projects={creation.projects}
              activeProjectId={creation.activeProjectId}
              canEditProjects={saveState === "saved" || saveState === "saving"}
              onCreateProject={handleNewBlankProject}
              onOpenProject={openSavedProject}
              projectActions={projectLibrary.actions}
            />
            <main className={"workspace " + (mobileChat ? "chat-mobile" : "")}>
              <CreationStorageNotice
                state={persistence.state}
                message={projectLibrary.message}
                hasRecoveryDraft={Boolean(persistence.recoveryDraft)}
                onRead={persistence.retryRead}
                onSave={persistence.retrySave}
                onDownload={persistence.downloadDraft}
              />
              {active === "landing" && (
                <StartPage
                  compact={sidebar.compact}
                  onCreateProject={handleCreateProject}
                  draft={creation.homeDraft}
                  onDraftChange={updateHomeDraft}
                  onOpenModel={() => open("settings/providers")}
                  onOpenSkills={() => open("skills")}
                  onOpenExtension={open}
                  modelConfigured={homeModelConfig.configured}
                  skills={skillRegistry.listRecords()}
                  onApplySkill={applySkillToHome}
                  recentProjects={creation.projects}
                  onOpenProject={openSavedProject}
                  onOpenProjects={() => open("projects")}
                />
              )}
              {(active === "workspace" || workspaceVisited) && (
                <div
                  className="workspace-content"
                  hidden={active !== "workspace"}
                >
                  <CanvasImageCommandContext.Provider
                    value={{
                      projectId: activeProject?.id,
                      visionCaption,
                      reviewComments: activeProject?.reviewComments,
                      ...canvasPorts(activeProject?.items, persistence.flush),
                      updateItemTags,
                      createTag,
                      customTags: activeProject?.customTags ?? [],
                      favoriteIds,
                      addToAgent: addCanvasToAgent,
                      updateItem: (id, patch) =>
                        updateCanvasItems((current) =>
                          current.map((item) =>
                            item.id === id ? { ...item, ...patch } : item,
                          ),
                        ),
                      deleteItem: (id) =>
                        updateCanvasItems((current) =>
                          removeCanvasItems(current, [id]),
                        ),
                      retryTask: (id) => {
                        if (activeProject) retryTask(activeProject.id, id);
                      },
                      regenerateTask: (id) => {
                        if (activeProject)
                          regenerateImageTask(activeProject.id, id);
                      },
                      openPreview: (id, title) => {
                        const source = activeProject?.items.find(
                          (item) => item.id === id,
                        );
                        if (source)
                          setImagePreview({
                            source,
                            title: title ?? source.title,
                          });
                      },
                      submit: (input) =>
                        submitImageCommand({ origin: "canvas", input }),
                      cancel: cancelTask,
                      query: queryTask,
                      tasks: activeProject?.tasks ?? [],
                      model: activeProject?.model ?? "",
                      providerConnectionId:
                        activeProject?.composerDraft.providerConnectionId ??
                        activeProject?.tasks.at(-1)?.providerConnectionId ??
                        readProviderConnections().find(
                          (connection) =>
                            connection.baseUrl ===
                              activeProject?.providerBaseUrl &&
                            connection.credentialRef ===
                              activeProject?.providerCredentialRef,
                        )?.id,
                      textModel:
                        readProviderConnections()
                          .filter(
                            (c) =>
                              isConnectionReady(c) &&
                              (!activeProject?.providerCredentialRef ||
                                c.credentialRef ===
                                  activeProject.providerCredentialRef),
                          )
                          .flatMap((c) => enabledModelsForConnection(c))
                          .find((m) => m.kind === "text")?.id ?? "",
                      models: [
                        ...new Set(
                          readProviderConnections()
                            .filter((c) => isConnectionReady(c))
                            .flatMap((c) =>
                              enabledModelsForConnection(c).map((m) => m.id),
                            ),
                        ),
                      ],
                      disabledReason: activeProject
                        ? undefined
                        : "请先新建或打开项目，再提交图片生成。",
                      imageConfigured: homeModelConfig.configured,
                      configure: () => open("settings/providers"),
                    }}
                  >
                    <Canvas
                      teamActions={
                        teamRunning && (
                          <>
                            {teamApproval && (
                              <>
                                <Button
                                  isPill
                                  onClick={() =>
                                    collaboration.decide(teamApproval, true)
                                  }
                                >
                                  {teamApproval.round ? "批准裁决" : "批准派发"}
                                </Button>
                                <Button
                                  isPill
                                  onClick={() =>
                                    collaboration.decide(teamApproval, false)
                                  }
                                >
                                  {teamApproval.round ? "打回裁决" : "打回计划"}
                                </Button>
                              </>
                            )}
                            <Button isPill onClick={collaboration.takeOver}>
                              接管团队
                            </Button>
                          </>
                        )
                      }
                      projectStatus={
                        activeProject && (
                          <div
                            className="project-task-status"
                            aria-live="polite"
                            aria-label={activeProject.name}
                          >
                            {activeProject.tasks.slice(-1).map((task) => {
                              const retry = taskRetryAvailability(
                                task,
                                activeProject.tasks,
                              );
                              const retryReason = !retry.indices.length
                                ? retry.blockedReason
                                : undefined;
                              return (
                                <span
                                  key={task.id}
                                  className={`project-task-${task.status}`}
                                >
                                  <span className="project-task-label">
                                    {generationProgress.taskLabel}
                                  </span>
                                  {task.status === "running" && (
                                    <button
                                      className="ui-button"
                                      type="button"
                                      onClick={() => cancelTask(task.id)}
                                    >
                                      取消
                                    </button>
                                  )}
                                  {(task.status === "partial" ||
                                    task.status === "failed" ||
                                    task.status === "offline" ||
                                    task.status === "cancelled" ||
                                    task.status === "interrupted") && (
                                    <button
                                      className="ui-button"
                                      type="button"
                                      disabled={!retry.indices.length}
                                      title={retryReason}
                                      aria-description={retryReason}
                                      onClick={() =>
                                        retryTask(activeProject.id, task.id)
                                      }
                                    >
                                      重试
                                    </button>
                                  )}
                                </span>
                              );
                            })}
                            <MiniMaxSave
                              project={activeProject}
                              flush={persistence.flush}
                            />
                            <span className="project-save-state">
                              {generationProgress.saveLabel}
                            </span>
                          </div>
                        )
                      }
                      key={`${activeProject?.id ?? "demo-canvas"}:${persistence.loadEpoch}`}
                      initialCanvas={activeProject?.canvas}
                      importedGroupLayouts={activeProject?.importedGroupLayouts}
                      onFlush={persistence.flush}
                      onPersistDesignCard={
                        activeProject
                          ? async (write, assertCurrent) => {
                              const projectId = activeProject.id;
                              const writtenAt = Date.now();
                              await persistence.persistBeforePublish(
                                (snapshot, rebasing) => {
                                  if (
                                    !snapshot.projects.some(
                                      ({ id }) => id === projectId,
                                    )
                                  ) {
                                    if (rebasing) return snapshot;
                                    throw new Error(
                                      "项目已关闭，设计结果未写入。",
                                    );
                                  }
                                  return {
                                    ...snapshot,
                                    projects: snapshot.projects.map(
                                      (project) =>
                                        project.id === projectId
                                          ? writeDesignCard(
                                              project,
                                              write,
                                              rebasing,
                                              writtenAt,
                                            )
                                          : project,
                                    ),
                                  };
                                },
                                assertCurrent,
                              );
                              const live = creationRef.current;
                              if (live.activeProjectId === projectId) {
                                const saved = live.projects.find(
                                  ({ id }) => id === projectId,
                                );
                                if (saved) replaceCanvasItems(saved.items);
                              }
                            }
                          : undefined
                      }
                      operationDisabledReason={conversationDisabledReason}
                      onAtomicChange={
                        activeProject
                          ? (items, canvas) => {
                              updateProject(activeProject.id, (project) => ({
                                ...project,
                                items,
                                canvas,
                                updatedAt: Date.now(),
                              }));
                              replaceCanvasItems(items);
                            }
                          : undefined
                      }
                      projectId={activeProject?.id}
                      agentViewRef={agentViewRef}
                      onAgentViewChange={() => agentConnection.pushState()}
                      onCanvasChange={
                        activeProject
                          ? (canvas) =>
                              updateProject(activeProject.id, (project) => ({
                                ...project,
                                canvas,
                                updatedAt: Date.now(),
                              }))
                          : undefined
                      }
                      onOpen={(view) => {
                        if (view === "project-records" && activeProject) {
                          setRecordsProjectId(activeProject.id);
                          return;
                        }
                        if (
                          view === "assets" &&
                          activeProject &&
                          canNavigateWorkspace()
                        ) {
                          setAssetDock(true);
                          setModalValue("assets");
                        } else open(view);
                      }}
                      onOpenTasks={() => setModal("tasks")}
                      taskOverview={taskOverview}
                      onTaskOverviewChange={updateTaskOverview}
                      tasks={activeProject?.tasks}
                      onCancelTask={cancelTask}
                      onRetryTask={(taskId) => {
                        if (activeProject) retryTask(activeProject.id, taskId);
                      }}
                      chatOpen={chat}
                      covered={
                        (workspacePanel &&
                          !(modal === "assets" && assetDock)) ||
                        (chatCoversCanvas && mobileChat && chat)
                      }
                      onOpenChat={() => {
                        setChat(true);
                        setMobileChat(true);
                      }}
                      items={activeProject?.items ?? canvasItems}
                      onItemsChange={updateCanvasItems}
                      likedIds={likedIds}
                      onToggleLike={toggleLike}
                    />
                    {imagePreview && (
                      <ImageLightbox
                        key={imagePreview.source.id}
                        source={imagePreview.source}
                        title={imagePreview.title}
                        compact={sidebar.compact}
                        onClose={() => setImagePreview(undefined)}
                      />
                    )}
                  </CanvasImageCommandContext.Provider>
                  <div
                    className={"chat-container " + (!chat ? "chat-hidden" : "")}
                  >
                    <ConversationPanel
                      overlay={sidebar.narrow && mobileChat && chat}
                      onOpen={open}
                      project={activeProject}
                      readOnlyMessages={selectedChat?.messages}
                      onRewindMessage={rewindMessage}
                      rewindBusy={rewindBusy}
                      executionDisabledReason={conversationDisabledReason}
                      currentModel={
                        conversationDraft?.model ?? activeProject?.model
                      }
                      onSelectChat={handleSelectChat}
                      modelOptions={[
                        ...new Set(
                          [
                            conversationDraft?.model ?? activeProject?.model,
                            parseModelProvider(
                              localStorage.getItem(MODEL_PROVIDER_STORAGE_KEY),
                            ).profile.model,
                          ].filter((model): model is string => Boolean(model)),
                        ),
                      ]}
                      modelConfigured={homeModelConfig.configured}
                      onModelChange={handleProjectModelChange}
                      composerDraft={conversationDraft}
                      onDraftChange={handleProjectDraftChange}
                      onSend={activeProject ? handleSendMessage : undefined}
                      onDeleteMessage={
                        activeProject ? handleDeleteMessage : undefined
                      }
                      skills={skillRegistry.listRecords()}
                      onApplySkill={applySkillToProject}
                      voiceEnabled={active === "workspace" && chat}
                      agent={
                        activeProject
                          ? {
                              connected: agentState.status === "connected",
                              onRewind: rewindAgentMessage,
                              connectionRevision: agentState.connectionRevision,
                              conversation: agentState.conversation,
                              preparing: agentState.preparing,
                              connecting:
                                agentState.status === "connecting" ||
                                desktopAgentState.pending,
                              error:
                                agentState.error || desktopAgentState.error,
                              usage: agentState.usage,
                              usageError: agentState.usageError,
                              onRefreshUsage: () => {
                                void agentConnection.refreshUsage();
                              },
                              models: agentState.models.map(
                                (model) => model.model || model.id,
                              ),
                              onConnect: (fresh) => {
                                void desktopAgentLifecycle
                                  .connect(fresh)
                                  .catch((error) => {
                                    console.warn(
                                      "[App] desktopAgentLifecycle connect failed:",
                                      error,
                                    );
                                  });
                              },
                              sending: agentState.sending,
                              freshDisabledReason: activeProject.chats
                                ? "当前聊天的线程不能被替换；请继续当前聊天。"
                                : undefined,
                              activity: agentState.activity,
                              messages:
                                agentState.status === "disconnected" ||
                                agentState.status === "error"
                                  ? (selectedChat?.messages ?? []).map(
                                      ({ content, ...message }) => ({
                                        ...message,
                                        text: content,
                                      }),
                                    )
                                  : agentState.messages,
                              pendingApproval: agentState.pendingApproval,
                              permissionMode: agentPermission,
                              onPermissionModeChange: (mode) =>
                                agentConnection.setPermissionMode(mode),
                              ...projectAgentPorts(activeProject),
                              onInterrupt: () => agentConnection.interrupt(),
                              onDecision: (decision) =>
                                agentConnection.resolveApproval(decision),
                            }
                          : undefined
                      }
                      onClose={() => {
                        const focusAtClose = document.activeElement;
                        setChat(false);
                        setMobileChat(false);
                        requestAnimationFrame(() => {
                          // Do not steal focus if the user has already moved into
                          // the canvas while React was closing the panel.
                          if (
                            document.activeElement === focusAtClose ||
                            document.activeElement === document.body
                          )
                            document
                              .querySelector<HTMLButtonElement>(".chat-reopen")
                              ?.focus({ preventScroll: true });
                        });
                      }}
                    />
                  </div>
                </div>
              )}
              {active === "skills" && (
                <DeferredPanelBoundary key="skills">
                  <SkillsPage
                    registry={skillRegistry}
                    onApply={applySkillToHome}
                    onOpenMcp={() => open("settings/mcp")}
                    onOpenModels={() => open("settings/providers")}
                    onApplyPartner={applyPartnerToHome}
                    defaultView={extensionView}
                  />
                </DeferredPanelBoundary>
              )}
              {active === "projects" && (
                <DeferredPanelBoundary key={active}>
                  <LibraryPage
                    key={active}
                    view="projects"
                    onOpen={open}
                    projects={creation.projects}
                    projectActions={projectLibrary.actions}
                    onOpenProject={openSavedProject}
                    localWorkspaces={localWorkspaces}
                    onOpenLocalWorkspace={
                      isTauri() ? openLocalWorkspace : undefined
                    }
                    localWorkspacesBusy={localWorkspacesBusy}
                    localWorkspacesError={localWorkspacesError}
                  >
                    <MiniMaxExchange
                      projects={creation.projects}
                      revision={creation.revision}
                      getRevision={() => creationRef.current.revision}
                      flush={persistence.flush}
                    />
                  </LibraryPage>
                </DeferredPanelBoundary>
              )}
              <div
                ref={setPanelHost}
                className="workspace-panel-host"
                data-docked={modal === "assets" && assetDock}
                data-workspace={active === "workspace"}
                data-chat-visible={active === "workspace" && chat}
                hidden={!workspacePanel}
              />
            </main>
          </div>
          <CanvasCollectionsPanels
            key={activeProject?.id ?? "empty"}
            items={canvasItems.map((item) => ({
              ...item,
              tags: effectiveTags(item.tags, favoriteIds.has(item.id)),
            }))}
            likedIds={likedIds}
            likesOpen={active === "workspace" && likesOpen}
            tagsOpen={active === "workspace" && tagsOpen}
            customTags={activeProject?.customTags ?? []}
            activation={collectionActivation}
            activePanel={activeCollection}
            onActivate={setActiveCollection}
            onCloseLikes={() => setLikesOpen(false)}
            onCloseTags={() => setTagsOpen(false)}
            onLocate={locate}
            onLike={toggleLike}
            onRename={renameCanvasItem}
            onUpdateTags={updateItemTags}
            onCreateTag={createTag}
          />
          {pendingApproval && pendingApprovalTask && (
            <TaskExecutionApproval
              task={pendingApprovalTask}
              gates={pendingApproval.gates}
              onApprove={() => resolveTaskApproval(true)}
              onCancel={() => resolveTaskApproval(false)}
            />
          )}
          {modal === "storyboard" && (
            <DeferredPanelBoundary>
              <StoryboardWorkflowPanel
                key={`${activeProject?.id}:${activeProject?.activeChatId}`}
                run={storyboardWorkflow.run}
                extract={storyboardWorkflow.extract}
                repair={storyboardWorkflow.repair}
                apply={storyboardWorkflow.apply}
                onClose={() => setModal("")}
                disabledReason={conversationDisabledReason}
              />
            </DeferredPanelBoundary>
          )}
          {modal && modal !== "storyboard" && (
            <Panel
              host={panelHost}
              view={modal === "assets" && assetDock ? "assetDock" : modal}
              title={resolveShellRoute(modal).route.title}
              modeless={modal === "assets" && active === "workspace"}
              className={
                modal === "assets" && active === "workspace"
                  ? "canvas-asset-dialog"
                  : undefined
              }
              onClose={() => setModal("")}
            >
              <DeferredPanelBoundary key={modal} onClose={() => setModal("")}>
                {modal === "search" ? (
                  <CatalogPanel
                    saveState={saveState}
                    onRetryRead={persistence.retryRead}
                    items={canvasItems.map((item) => ({
                      ...item,
                      tags: effectiveTags(item.tags, favoriteIds.has(item.id)),
                    }))}
                    assets={[...assets, ...subjects]}
                    onOpenAsset={(detail) => open("assets", { detail })}
                    onOpenAssets={(filter) => open("assets", { filter })}
                    projects={projectLibrary.projects}
                    onOpenProject={openSavedProject}
                    onLocate={locate}
                    onClose={() => setModal("")}
                  />
                ) : modal === "prompts" ? (
                  <PromptLibraryPanel
                    target={
                      active === "workspace" && activeProject
                        ? "图片对话草稿"
                        : "首页草稿"
                    }
                    onClose={() => setModal("")}
                    onApply={(text) => {
                      const project =
                        active === "workspace" ? activeProject : undefined;
                      const draft =
                        project?.composerDraft ?? creationRef.current.homeDraft;
                      const prompt = [draft.prompt.trimEnd(), text]
                        .filter(Boolean)
                        .join("\n\n");
                      if (prompt.length > 4000)
                        return "加入后超过 4,000 字符，请先精简草稿或选择更短的提示词。";
                      if (project)
                        updateProject(project.id, (current) => ({
                          ...current,
                          composerDraft: {
                            ...current.composerDraft,
                            prompt,
                            updatedAt: Date.now(),
                          },
                          updatedAt: Date.now(),
                        }));
                      else
                        updateHomeDraft({
                          ...draft,
                          prompt,
                          updatedAt: Date.now(),
                        });
                    }}
                  />
                ) : modal === "shortcuts" ? (
                  <ShortcutsPanel onClose={() => setModal("")} />
                ) : modal === "settings" ? (
                  <SettingsPanel
                    flushBeforeSwitch={persistence.flush}
                    key={settingsSection}
                    initialSection={settingsSection}
                    compactWeb={sidebar.compact && !isTauri()}
                    saveState={saveState}
                    revision={creation.revision}
                    projects={creation.projects}
                    activeProject={
                      active === "workspace" ? activeProject : undefined
                    }
                    registry={skillRegistry}
                    workflows={workflows}
                    onClose={() => setModal("")}
                  />
                ) : modal === "assets" ? (
                  <AssetPanel
                    search={assetDock ? undefined : assetSearch}
                    docked={assetDock}
                    onExpand={() => setAssetDock(false)}
                    onDock={
                      active === "workspace"
                        ? () => setAssetDock(true)
                        : undefined
                    }
                    project={activeProject}
                    projects={creation.projects}
                    libraryAssets={assets}
                    onOpenStoryboard={() => setModal("storyboard")}
                    onClose={() => setModal("")}
                    archive={assetArchive}
                    archiveAssets={assets}
                    assets={[
                      ...(activeProject
                        ? workspaceAssets(
                            activeProject,
                            creation.projects,
                            assets,
                          )
                        : assets),
                      ...storyboardAssets(activeProject?.items ?? []),
                    ]}
                    subjects={subjects}
                    projectScoped={Boolean(activeProject)}
                    trashedAssets={trashedAssets}
                    onAdd={add}
                    onDeleteAsset={(assetId) => {
                      const asset =
                        assets.find((item) => item.id === assetId) ??
                        subjects.find((item) => item.id === assetId);
                      if (!asset) {
                        throw new Error("找不到要移入垃圾箱的素材。");
                      }
                      setTrashedAssets(softDeleteAssetToTrash(asset));
                    }}
                    onRestoreAsset={(assetId) => {
                      const { records, restored } =
                        restoreAssetFromTrash(assetId);
                      setTrashedAssets(records);
                      if (!restored) {
                        throw new Error("垃圾箱中找不到该素材。");
                      }
                      if (
                        restored.type === "subject" &&
                        !subjects.some((item) => item.id === restored.id)
                      ) {
                        setSubjects((current) => [...current, restored]);
                      }
                    }}
                  />
                ) : modal === "tasks" ? (
                  <TaskWorkbench
                    project={activeProject}
                    overview={taskOverview}
                    onOverviewChange={updateTaskOverview}
                    onQueryTask={!isTauri() ? queryTask : undefined}
                    visualInputActions={
                      activeProject && {
                        models: visualDraftModels(),
                        analyzeProduct(assetId, signal) {
                          return analyzeAppProductImage(
                            assetId,
                            () =>
                              readVisualInputProject(
                                activeProject.id,
                                activeProject.activeChatId,
                              ),
                            signal,
                          );
                        },
                        async saveProduct(profile) {
                          await assertArchivedImages([
                            profile.canonicalAssetId,
                          ]);
                          readVisualInputProject(
                            activeProject.id,
                            activeProject.activeChatId,
                          );
                          updateProject(activeProject.id, (project) => ({
                            ...project,
                            visualInputs: saveProjectProduct(project, profile),
                            updatedAt: Date.now(),
                          }));
                          await persistence.flush();
                        },
                        async saveReferences(refs, previous) {
                          await assertArchivedImages(
                            refs.map(({ assetId }) => assetId),
                          );
                          const project = readVisualInputProject(
                            activeProject.id,
                            activeProject.activeChatId,
                          );
                          if (
                            !sameJson(
                              projectVisualReferences(project),
                              previous,
                            )
                          )
                            throw new Error("参考图用途已变化，请重新确认。");
                          updateProject(project.id, (current) => ({
                            ...current,
                            visualInputs: saveProjectVisualReferences(
                              current,
                              refs,
                            ),
                            updatedAt: Date.now(),
                          }));
                          await persistence.flush();
                        },
                        async createDraft(goal, productId, modelId) {
                          const project = readVisualInputProject(
                            activeProject.id,
                            activeProject.activeChatId,
                          );
                          const draft = createConfirmedVisualDraft(
                            project,
                            goal,
                            productId,
                            modelId,
                          );
                          await assertArchivedImages(
                            draft.assetBindings.confirmedInputs!.references.map(
                              ({ assetId }) => assetId,
                            ),
                          );
                          const withRules = await snapshotDesktopVisualRules(
                            draft,
                            project,
                          );
                          readVisualInputProject(
                            project.id,
                            project.activeChatId,
                          );
                          const saved = stageOrchestrator.proposeVisualPlan(
                            prepareDirectedVisualDraft(withRules, project),
                            null,
                          );
                          await persistence.flush();
                          return saved.id;
                        },
                      }
                    }
                    stageWriteDisabledReason={
                      saveState === "saved" || saveState === "saving"
                        ? undefined
                        : "项目尚未保存成功，阶段操作暂不可用；请先处理项目恢复提示。"
                    }
                    onStageDecision={async (projectId, input) => {
                      if (
                        input.gate === "plan" &&
                        input.decision === "approve"
                      ) {
                        await stageExecution.execute(projectId, input, input);
                        return;
                      }
                      stageOrchestrator.decideStage(input, projectId);
                      await persistence.flush();
                    }}
                    onExecuteStage={(
                      projectId,
                      planId,
                      stageIndex,
                      expectedRevision,
                    ) =>
                      stageExecution.execute(projectId, {
                        planId,
                        stageIndex,
                        expectedRevision,
                      })
                    }
                    onCancelStage={(projectId) =>
                      stageExecution.cancel(projectId)
                    }
                    onRetryStage={async (
                      projectId,
                      planId,
                      stageIndex,
                      revision,
                    ) => {
                      if (
                        stageOrchestrator.getPlan(planId)?.visual
                          ?.takenOverAt !== undefined
                      ) {
                        await stageExecution.replan(
                          projectId,
                          planId,
                          revision,
                        );
                        return;
                      }
                      const review = retryVisualReview(
                        projectId,
                        planId,
                        stageIndex,
                        revision,
                      );
                      if (review) {
                        await review;
                        return;
                      }
                      stageOrchestrator.retryStage(
                        planId,
                        stageIndex,
                        revision,
                        projectId,
                      );
                      await persistence.flush();
                    }}
                    onRequestPlanApproval={async (
                      projectId,
                      planId,
                      stageIndex,
                      revision,
                    ) => {
                      stageOrchestrator.requestStageApproval(
                        planId,
                        stageIndex,
                        "plan",
                        revision,
                        projectId,
                      );
                      await persistence.flush();
                    }}
                    onCommentsChange={(reviewComments) => {
                      if (activeProject)
                        updateProject(activeProject.id, (project) => ({
                          ...project,
                          reviewComments,
                          updatedAt: Date.now(),
                        }));
                    }}
                    onClose={() => setModal("")}
                    onConfigure={() => open("settings/providers")}
                    onCancelTask={cancelTask}
                    onPauseTask={pauseTask}
                    canPauseTask={canPauseTask}
                    onResumeTask={resumeTask}
                    onRetryTask={(taskId) => {
                      if (activeProject) retryTask(activeProject.id, taskId);
                    }}
                    onRetryOutput={(taskId, index) => {
                      if (activeProject)
                        retryTask(activeProject.id, taskId, index);
                    }}
                  />
                ) : (
                  <InfoPanel
                    view={modal}
                    onClose={() => setModal("")}
                    onConfigure={() => open("settings/providers")}
                  />
                )}
              </DeferredPanelBoundary>
            </Panel>
          )}
          {activeProject &&
            recordsProjectId === activeProject.id &&
            active === "workspace" && (
              <ModalDialog
                className="project-records-modal"
                isOpen
                size="lg"
                title="文档与组合"
                onClose={() => setRecordsProjectId("")}
              >
                <ProjectRecordsPanel
                  key={activeProject.id}
                  project={activeProject}
                  run={runRecordAction}
                />
              </ModalDialog>
            )}
          <CredentialRequestDialog />
          {closeRequest && (
            <ModalDialog
              isOpen
              size="sm"
              title="关闭 KK Design？"
              onClose={() => closeRequest.finish("cancel")}
              footer={
                <>
                  <Button onClick={() => closeRequest.finish("cancel")}>
                    取消
                  </Button>
                  <Button onClick={() => closeRequest.finish("exit")}>
                    保存并退出
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => closeRequest.finish("minimize")}
                  >
                    最小化到任务栏
                  </Button>
                </>
              }
            >
              最小化后，工作台会继续运行。
            </ModalDialog>
          )}
        </div>
      </CanvasMessageOrigin.Provider>
    </DesktopUpdateContext.Provider>
  );
}

// Screen layout is the final owner; imports in components execute earlier.
