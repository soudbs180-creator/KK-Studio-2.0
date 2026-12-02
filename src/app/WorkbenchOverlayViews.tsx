import CanvasCollectionsPanels from "../components/CanvasCollectionsPanels";
import { effectiveTags } from "../domain/collectionTags";
import DeferredPanelBoundary from "../components/DeferredPanelBoundary";
import Modal from "../components/Modal";
import { ProjectRecordsPanel } from "../features/projects/index.ts";
import { ModalDialog } from "../components/ui/ModalDialog";
import WorkspacePanel from "../components/WorkspacePanel";
import CredentialRequestDialog from "../components/settings/CredentialRequestDialog.tsx";
import TaskExecutionApproval from "../components/TaskExecutionApproval";
import StoryboardWorkflowPanel from "../components/workflows/StoryboardWorkflowPanel.tsx";
import { Button } from "../components/ui/Button.tsx";
import { resolveShellRoute } from "./shellRoutes.ts";
import type { WorkbenchController } from "./useWorkbenchController.ts";
import { WorkbenchPanelContent } from "./WorkbenchPanelContent.tsx";

export function WorkbenchOverlayViews({
  model,
}: {
  model: WorkbenchController;
}) {
  const {
    active,
    recordsProjectId,
    setRecordsProjectId,
    modal,
    setModal,
    closeRequest,
    panelHost,
    assetDock,
    taskDetailOpen,
    likesOpen,
    setLikesOpen,
    tagsOpen,
    setTagsOpen,
    activeCollection,
    setActiveCollection,
    collectionActivation,
    activeProject,
    canvasItems,
    favoriteIds,
    likedIds,
    pendingApproval,
    pendingApprovalTask,
    resolveTaskApproval,
    conversationDisabledReason,
    storyboardWorkflow,
    renameCanvasItem,
    runRecordAction,
    toggleLike,
    updateItemTags,
    createTag,
    locate,
  } = model;
  const workspaceAssetsOpen = modal === "assets" && active === "workspace";
  const Panel = model.workspacePanel ? WorkspacePanel : Modal;
  return (
    <>
      {" "}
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
          title={
            resolveShellRoute(taskDetailOpen ? "tasks" : modal).route.title
          }
          modeless={workspaceAssetsOpen}
          className={workspaceAssetsOpen ? "canvas-asset-dialog" : undefined}
          onClose={() => setModal("")}
        >
          <DeferredPanelBoundary key={modal} onClose={() => setModal("")}>
            <WorkbenchPanelContent model={model} />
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
    </>
  );
}
