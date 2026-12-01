import Canvas from "../components/Canvas";
import ConversationPanel from "../components/ConversationPanel";
import { MiniMaxSave } from "../features/projects/index.ts";
import {
  CanvasImageCommandContext,
  taskRetryAvailability,
} from "../features/creation/index.ts";
import { agentConnection } from "../features/agent/index.ts";
import ImageLightbox from "../components/image-edit/ImageLightbox.tsx";
import { Button } from "../components/ui/Button.tsx";
import type { WorkbenchController } from "./useWorkbenchController.ts";

import {
  workbenchCanvasCommands,
  workbenchCanvasInteractions,
} from "./workbenchCanvasBindings.ts";
import { workbenchChatBindings } from "./workbenchChatBindings.ts";

function TeamActions({ model }: { model: WorkbenchController }) {
  const { collaboration, teamApproval } = model;
  return (
    <>
      {teamApproval && (
        <>
          <Button
            isPill
            onClick={() => collaboration.decide(teamApproval, true)}
          >
            {teamApproval.round ? "批准裁决" : "批准派发"}
          </Button>
          <Button
            isPill
            onClick={() => collaboration.decide(teamApproval, false)}
          >
            {teamApproval.round ? "打回裁决" : "打回计划"}
          </Button>
        </>
      )}
      <Button isPill onClick={collaboration.takeOver}>
        接管团队
      </Button>
    </>
  );
}

export function WorkbenchWorkspaceView({
  model,
}: {
  model: WorkbenchController;
}) {
  const {
    active,
    modal,
    assetDock,
    workspacePanel,
    sidebar,
    chatCoversCanvas,
    chat,
    mobileChat,
    skillRegistry,
    persistence,
    homeModelConfig,
    activeProject,
    taskOverview,
    updateTaskOverview,
    canvasItems,
    likedIds,
    cancelTask,
    retryTask,
    conversationDisabledReason,
    selectedChat,
    conversationDraft,
    rewindMessage,
    cleanBranch,
    rewindBusy,
    generationProgress,
    imagePreview,
    setImagePreview,
    updateCanvasItems,
    applySkillToProject,
    handleSendMessage,
    handleProjectDraftChange,
    handleProjectModelChange,
    handleSelectChat,
    handleDeleteMessage,
    agentViewRef,
    teamRunning,
    toggleLike,
    open,
  } = model;

  return (
    <div className="workspace-content" hidden={active !== "workspace"}>
      <CanvasImageCommandContext.Provider
        value={workbenchCanvasCommands(model)}
      >
        <Canvas
          teamActions={teamRunning && <TeamActions model={model} />}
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
                      {[
                        "partial",
                        "failed",
                        "offline",
                        "cancelled",
                        "interrupted",
                      ].includes(task.status) && (
                        <button
                          className="ui-button"
                          type="button"
                          disabled={!retry.indices.length}
                          title={retryReason}
                          aria-description={retryReason}
                          onClick={() => retryTask(activeProject.id, task.id)}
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
          {...workbenchCanvasInteractions(model)}
          operationDisabledReason={conversationDisabledReason}
          projectId={activeProject?.id}
          agentViewRef={agentViewRef}
          onAgentViewChange={() => agentConnection.pushState()}
          taskOverview={taskOverview}
          onTaskOverviewChange={updateTaskOverview}
          tasks={activeProject?.tasks}
          onCancelTask={cancelTask}
          chatOpen={chat}
          covered={
            (workspacePanel && !(modal === "assets" && assetDock)) ||
            (chatCoversCanvas && mobileChat && chat)
          }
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
      <div className={"chat-container " + (!chat ? "chat-hidden" : "")}>
        <ConversationPanel
          overlay={sidebar.narrow && mobileChat && chat}
          onOpen={open}
          project={activeProject}
          readOnlyMessages={selectedChat?.messages}
          onCleanBranch={cleanBranch}
          onRewindMessage={rewindMessage}
          rewindBusy={rewindBusy}
          executionDisabledReason={conversationDisabledReason}
          currentModel={conversationDraft?.model ?? activeProject?.model}
          onSelectChat={handleSelectChat}
          {...workbenchChatBindings(model)}
          modelConfigured={homeModelConfig.configured}
          onModelChange={handleProjectModelChange}
          composerDraft={conversationDraft}
          onDraftChange={handleProjectDraftChange}
          onSend={activeProject ? handleSendMessage : undefined}
          onDeleteMessage={activeProject ? handleDeleteMessage : undefined}
          skills={skillRegistry.listRecords()}
          onApplySkill={applySkillToProject}
          voiceEnabled={active === "workspace" && chat}
        />
      </div>
    </div>
  );
}
