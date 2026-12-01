import { canNavigateWorkspace } from "../components/WorkspacePanel";
import {
  openMiniMaxWorkspace,
  type MiniMaxCanvas,
} from "../features/projects/index.ts";
import {
  createProject,
  type CreationProject,
} from "../features/creation/index.ts";
import { updateProjectChatView } from "../features/agent/index.ts";
import { createProjectCanvas } from "../domain/projectCanvas";
import {
  parseModelProvider,
  MODEL_PROVIDER_STORAGE_KEY,
} from "../domain/modelProvider";
import { resolveShellRoute } from "./shellRoutes.ts";
import { preloadShellRoute } from "./shellRouteLoaders.ts";
import type { WorkbenchLayoutPorts } from "./useWorkbenchLayout.ts";
import type { WorkbenchProjectPorts } from "./useWorkbenchProject.ts";

export function workbenchNavigation(
  layout: WorkbenchLayoutPorts,
  project: WorkbenchProjectPorts,
) {
  const {
    active,
    setActive,
    setExtensionView,
    modal,
    setModal,
    setAssetSearch,
    setAssetDock,
    setLikesOpen,
    setTagsOpen,
    setActiveCollection,
    setCollectionActivation,
    setSettingsSection,
    sidebar,
    chatCoversCanvas,
    chat,
    setChat,
    mobileChat,
    setMobileChat,
  } = layout;
  const {
    persistence,
    creationRef,
    commitCreation,
    saveStateRef,
    activeProjectIdRef,
    projectLibrary,
    activeProject,
    replaceCanvasItems,
  } = project;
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
  function openSkillsView(requestedView: string | undefined): void {
    if (requestedView === "partners") {
      setSettingsSection("extensions");
      setModal("settings");
      return;
    }
    setExtensionView(
      requestedView === "connectors"
        ? "connectors"
        : requestedView === "plugins"
          ? "plugins"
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

  function open(
    view: string,
    search?: WorkbenchLayoutPorts["assetSearch"],
  ): void {
    if (!canNavigateWorkspace()) return;
    setAssetSearch(search);
    setAssetDock(false);
    const { route, detail } = resolveShellRoute(view);
    if (route.preloadId)
      void preloadShellRoute(route.preloadId).catch((error) => {
        console.warn("[Workbench] Route preload failed:", error);
      });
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
  return {
    locate,
    handleNewBlankProject,
    openSavedProject,
    continueMiniMax,
    open,
  };
}
export type WorkbenchNavigationPorts = ReturnType<typeof workbenchNavigation>;
