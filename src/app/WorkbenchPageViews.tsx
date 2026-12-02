import { WorkbenchWorkspaceView } from "./WorkbenchWorkspaceView.tsx";
import { isTauri } from "@tauri-apps/api/core";
import DeferredPanelBoundary from "../components/DeferredPanelBoundary";
import StartPage from "../components/StartPage";
import { MiniMaxExchange } from "../features/projects/index.ts";
import { ROUTES } from "../../packages/creation-contracts/routeRegistry.ts";
import { shellPanels } from "./shellRouteLoaders.ts";
import type { WorkbenchController } from "./useWorkbenchController.ts";

const LibraryPage = shellPanels[ROUTES.projects.load];
const SkillsPage = shellPanels[ROUTES.skills.load];
export function WorkbenchPageViews({ model }: { model: WorkbenchController }) {
  const {
    active,
    extensionView,
    workspaceVisited,
    sidebar,
    skillRegistry,
    persistence,
    creation,
    creationRef,
    homeModelConfig,
    projectLibrary,
    updateHomeDraft,
    applySkillToHome,
    compileCommercialSheet,
    handleCreateProject,
    openSavedProject,
    open,
    localWorkspaces,
    localWorkspacesBusy,
    localWorkspacesError,
    openLocalWorkspace,
  } = model;

  return (
    <>
      {" "}
      {active === "landing" && (
        <StartPage
          compact={sidebar.compact}
          desktop={sidebar.surface === "desktop"}
          onCreateProject={handleCreateProject}
          compileCommercialSheet={compileCommercialSheet}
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
        <WorkbenchWorkspaceView model={model} />
      )}
      {active === "skills" && (
        <DeferredPanelBoundary key="skills">
          <SkillsPage
            registry={skillRegistry}
            onApply={applySkillToHome}
            onOpenMcp={() => open("settings/mcp")}
            onOpenPlugins={() => open("settings/plugins")}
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
            onOpenLocalWorkspace={isTauri() ? openLocalWorkspace : undefined}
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
    </>
  );
}
