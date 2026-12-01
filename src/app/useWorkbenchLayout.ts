import { useWorkbenchDialogs } from "./useWorkbenchDialogs.ts";
import { useEffect, useRef, useState } from "react";
import { useSidebarLayout } from "../components/useSidebarLayout";
import { canNavigateWorkspace } from "../components/WorkspacePanel";
import { getOrCreateGlobalBridge } from "../features/extensions/index.ts";

export function useWorkbenchLayout() {
  useEffect(() => {
    getOrCreateGlobalBridge();
  }, []);
  const [active, setActive] = useState("landing");
  const activePageRef = useRef(active);
  activePageRef.current = active;
  const [extensionView, setExtensionView] = useState<
    "skills" | "plugins" | "connectors"
  >("skills");
  const [workspaceVisited, setWorkspaceVisited] = useState(false);
  useEffect(() => {
    if (active === "workspace") setWorkspaceVisited(true);
  }, [active]);
  const [recordsProjectId, setRecordsProjectId] = useState("");
  const { modal, setModal, setModalValue, closeRequest, askCloseAction } =
    useWorkbenchDialogs(canNavigateWorkspace);
  const [panelHost, setPanelHost] = useState<HTMLDivElement | null>(null);
  const [assetSearch, setAssetSearch] =
    useState<
      import("../components/assets/AssetPanel.types").AssetPanelProps["search"]
    >();
  const [assetDock, setAssetDock] = useState(false);
  const taskDetailOpen = modal === "task-detail";
  const taskWorkbenchOpen = modal === "tasks" || taskDetailOpen;
  const workspacePanel =
    taskDetailOpen ||
    ["settings", "assets", "search", "prompts"].includes(modal);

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
  return {
    active,
    setActive,
    activePageRef,
    extensionView,
    setExtensionView,
    workspaceVisited,
    recordsProjectId,
    setRecordsProjectId,
    modal,
    setModal,
    setModalValue,
    closeRequest,
    askCloseAction,
    panelHost,
    setPanelHost,
    assetSearch,
    setAssetSearch,
    assetDock,
    setAssetDock,
    taskDetailOpen,
    taskWorkbenchOpen,
    workspacePanel,
    likesOpen,
    setLikesOpen,
    tagsOpen,
    setTagsOpen,
    activeCollection,
    setActiveCollection,
    collectionActivation,
    setCollectionActivation,
    settingsSection,
    setSettingsSection,
    sidebar,
    chatCoversCanvas,
    chat,
    setChat,
    mobileChat,
    setMobileChat,
  };
}
export type WorkbenchLayoutPorts = ReturnType<typeof useWorkbenchLayout>;
