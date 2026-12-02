import { workbenchStageActions } from "./workbenchStageActions.ts";
import { createWorkbenchVisualInputs } from "./workbenchVisualInputs.ts";
import { isTauri } from "@tauri-apps/api/core";
import { effectiveTags } from "../domain/collectionTags";
import { ROUTES } from "../../packages/creation-contracts/routeRegistry.ts";
import { shellPanels } from "./shellRouteLoaders.ts";
import type { WorkbenchController } from "./useWorkbenchController.ts";

import {
  workbenchAssetBindings,
  workbenchPromptBindings,
  workbenchReviewBindings,
} from "./workbenchPanelBindings.ts";

const PromptLibraryPanel = shellPanels[ROUTES.prompts.load];
const AssetPanel = shellPanels[ROUTES.assets.load];
const SettingsPanel = shellPanels[ROUTES.settings.load];
const CatalogPanel = shellPanels[ROUTES.search.load];
const ShortcutsPanel = shellPanels[ROUTES.shortcuts.load];
const InfoPanel = shellPanels[ROUTES.help.load];
const TaskWorkbench = shellPanels[ROUTES.tasks.load];
export function WorkbenchPanelContent({
  model,
}: {
  model: WorkbenchController;
}) {
  const {
    active,
    modal,
    setModal,
    assetSearch,
    assetDock,
    setAssetDock,
    taskWorkbenchOpen,
    settingsSection,
    sidebar,
    assets,
    skillRegistry,
    assetArchive,
    subjects,
    trashedAssets,
    workflows,
    persistence,
    creation,
    creationRef,
    saveState,
    projectLibrary,
    activeProject,
    taskOverview,
    updateTaskOverview,
    retrySelectedTask,
    canvasItems,
    favoriteIds,
    updateProject,
    cancelTask,
    queryTask,
    pauseTask,
    resumeTask,
    canPauseTask,
    stageOrchestrator,
    stageExecution,
    retryVisualReview,
    add,
    locate,
    openSavedProject,
    open,
  } = model;

  return (
    <>
      {" "}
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
          {...workbenchPromptBindings(model)}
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
          activeProject={active === "workspace" ? activeProject : undefined}
          registry={skillRegistry}
          workflows={workflows}
          onClose={() => setModal("")}
        />
      ) : modal === "assets" ? (
        <AssetPanel
          search={assetDock ? undefined : assetSearch}
          docked={assetDock}
          onExpand={() => setAssetDock(false)}
          onDock={active === "workspace" ? () => setAssetDock(true) : undefined}
          project={activeProject}
          projects={creation.projects}
          {...workbenchAssetBindings(model)}
          libraryAssets={assets}
          onOpenStoryboard={() => setModal("storyboard")}
          onClose={() => setModal("")}
          archive={assetArchive}
          archiveAssets={assets}

          subjects={subjects}
          projectScoped={Boolean(activeProject)}
          trashedAssets={trashedAssets}
          onAdd={add}
        />
      ) : taskWorkbenchOpen ? (
        <TaskWorkbench
          project={activeProject}
          overview={taskOverview}
          onOverviewChange={updateTaskOverview}
          onQueryTask={!isTauri() ? queryTask : undefined}
          visualInputActions={
            activeProject &&
            createWorkbenchVisualInputs(
              activeProject,
              creationRef,
              updateProject,
              persistence.flush,
              stageOrchestrator,
            )
          }
          {...workbenchStageActions(
            saveState,
            stageExecution,
            stageOrchestrator,
            retryVisualReview,
            persistence.flush,
          )}
          {...workbenchReviewBindings(model)}
          onClose={() => setModal("")}
          onConfigure={() => open("settings/providers")}
          onCancelTask={cancelTask}
          onPauseTask={pauseTask}
          canPauseTask={canPauseTask}
          onResumeTask={resumeTask}
          onRetryTask={retrySelectedTask}
          onRetryOutput={retrySelectedTask}
        />
      ) : (
        <InfoPanel
          view={modal}
          onClose={() => setModal("")}
          onConfigure={() => open("settings/providers")}
        />
      )}
    </>
  );
}
