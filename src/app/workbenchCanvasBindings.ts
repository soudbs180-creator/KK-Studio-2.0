import type { ContextType, ComponentProps } from "react";
import type { WorkbenchController } from "./useWorkbenchController.ts";
import { canvasPorts } from "./taskPorts.ts";
import { enabledModelsForConnection } from "../features/models/index.ts";
import { isConnectionReady } from "../domain/providerConnections.ts";
import type Canvas from "../components/Canvas";
import { canNavigateWorkspace } from "../components/WorkspacePanel";
import {
  CanvasImageCommandContext,
  readProviderConnections,
} from "../features/creation/index.ts";
import { writeDesignCard } from "../domain/designCompositionWriteback.ts";
import { removeCanvasItems } from "../domain/canvasItems";
export function workbenchCanvasCommands(
  model: WorkbenchController,
): NonNullable<ContextType<typeof CanvasImageCommandContext>> {
  const {
    persistence,
    homeModelConfig,
    activeProject,
    favoriteIds,
    cancelTask,
    queryTask,
    retryTask,
    regenerateImageTask,
    submitImageCommand,
    setImagePreview,
    updateCanvasItems,
    visionCaption,
    updateItemTags,
    createTag,
    open,
    addCanvasToAgent,
  } = model;
  return {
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
        current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      ),
    deleteItem: (id) =>
      updateCanvasItems((current) => removeCanvasItems(current, [id])),
    retryTask: (id) => {
      if (activeProject) retryTask(activeProject.id, id);
    },
    regenerateTask: (id) => {
      if (activeProject) regenerateImageTask(activeProject.id, id);
    },
    openPreview: (id, title) => {
      const source = activeProject?.items.find((item) => item.id === id);
      if (source)
        setImagePreview({
          source,
          title: title ?? source.title,
        });
    },
    submit: (input) => submitImageCommand({ origin: "canvas", input }),
    cancel: cancelTask,
    query: queryTask,
    tasks: activeProject?.tasks ?? [],
    model: activeProject?.model ?? "",
    providerConnectionId:
      activeProject?.composerDraft.providerConnectionId ??
      activeProject?.tasks.at(-1)?.providerConnectionId ??
      readProviderConnections().find(
        (connection) =>
          connection.baseUrl === activeProject?.providerBaseUrl &&
          connection.credentialRef === activeProject?.providerCredentialRef,
      )?.id,
    textModel:
      readProviderConnections()
        .filter(
          (c) =>
            isConnectionReady(c) &&
            (!activeProject?.providerCredentialRef ||
              c.credentialRef === activeProject.providerCredentialRef),
        )
        .flatMap((c) => enabledModelsForConnection(c))
        .find((m) => m.kind === "text")?.id ?? "",
    models: [
      ...new Set(
        readProviderConnections()
          .filter((c) => isConnectionReady(c))
          .flatMap((c) => enabledModelsForConnection(c).map((m) => m.id)),
      ),
    ],
    disabledReason: activeProject
      ? undefined
      : "请先新建或打开项目，再提交图片生成。",
    imageConfigured: homeModelConfig.configured,
    configure: () => open("settings/providers"),
  };
}

export function workbenchCanvasInteractions(
  model: WorkbenchController,
): Pick<
  ComponentProps<typeof Canvas>,
  | "onPersistDesignCard"
  | "onAtomicChange"
  | "onCanvasChange"
  | "onOpen"
  | "onOpenTasks"
  | "onRetryTask"
  | "onOpenChat"
> {
  const {
    setRecordsProjectId,
    setModal,
    setModalValue,
    setAssetDock,
    sidebar,
    setChat,
    setMobileChat,
    persistence,
    creationRef,
    activeProject,
    replaceCanvasItems,
    updateProject,
    retryTask,
    open,
  } = model;
  return {
    onPersistDesignCard: activeProject
      ? async (write, assertCurrent) => {
          const projectId = activeProject.id;
          const writtenAt = Date.now();
          await persistence.persistBeforePublish((snapshot, rebasing) => {
            if (!snapshot.projects.some(({ id }) => id === projectId)) {
              if (rebasing) return snapshot;
              throw new Error("项目已关闭，设计结果未写入。");
            }
            return {
              ...snapshot,
              projects: snapshot.projects.map((project) =>
                project.id === projectId
                  ? writeDesignCard(project, write, rebasing, writtenAt)
                  : project,
              ),
            };
          }, assertCurrent);
          const live = creationRef.current;
          if (live.activeProjectId === projectId) {
            const saved = live.projects.find(({ id }) => id === projectId);
            if (saved) replaceCanvasItems(saved.items);
          }
        }
      : undefined,
    onAtomicChange: activeProject
      ? (items, canvas) => {
          updateProject(activeProject.id, (project) => ({
            ...project,
            items,
            canvas,
            updatedAt: Date.now(),
          }));
          replaceCanvasItems(items);
        }
      : undefined,
    onCanvasChange: activeProject
      ? (canvas) =>
          updateProject(activeProject.id, (project) => ({
            ...project,
            canvas,
            updatedAt: Date.now(),
          }))
      : undefined,
    onOpen: (view) => {
      if (view === "project-records" && activeProject) {
        setRecordsProjectId(activeProject.id);
        return;
      }
      if (view === "assets" && activeProject && canNavigateWorkspace()) {
        setAssetDock(true);
        setModalValue("assets");
      } else open(view);
    },
    onOpenTasks: (placement) =>
      setModal(
        placement === "canvas" && !sidebar.narrow ? "task-detail" : "tasks",
      ),
    onRetryTask: (taskId) => {
      if (activeProject) retryTask(activeProject.id, taskId);
    },
    onOpenChat: () => {
      setChat(true);
      setMobileChat(true);
    },
  };
}
