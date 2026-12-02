import { isTauri } from "@tauri-apps/api/core";
import { DesktopUpdateContext } from "./runtime/desktopUpdate";
import TopBar from "./components/TopBar";
import { WorkbenchOverlayViews } from "./app/WorkbenchOverlayViews.tsx";
import { WorkbenchPageViews } from "./app/WorkbenchPageViews.tsx";
import Sidebar from "./components/Sidebar";
import { CanvasMessageOrigin } from "./components/chat/CanvasMessageOrigin";
import CreationStorageNotice from "./components/CreationStorageNotice";
import "./runtime/appInfo";
import "./features/plugins/index.ts";
import { useWorkbenchController } from "./app/useWorkbenchController.ts";

import "./app/workbenchStyles.ts";

export default function App() {
  const model = useWorkbenchController();
  const {
    active,
    modal,
    setPanelHost,
    assetDock,
    taskWorkbenchOpen,
    workspacePanel,
    sidebar,
    chat,
    mobileChat,
    persistence,
    creation,
    desktopUpdate,
    saveState,
    projectLibrary,
    activeProject,
    canvasItems,
    locate,
    handleNewBlankProject,
    openSavedProject,
    open,
    openLocalWorkspace,
  } = model;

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
              compact={sidebar.compact}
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
                  : modal === "assets" && !assetDock
                    ? "assets"
                    : taskWorkbenchOpen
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
              workspaceRail={isTauri() && active === "workspace"}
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
              <WorkbenchPageViews model={model} />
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
          <WorkbenchOverlayViews model={model} />
        </div>
      </CanvasMessageOrigin.Provider>
    </DesktopUpdateContext.Provider>
  );
}
