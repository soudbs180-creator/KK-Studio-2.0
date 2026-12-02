import type { ModelAccessChannel } from "../../domain/modelAccessChannels.ts";
import type { SettingsPreferences } from "../../domain/settings";
import {
  SETTINGS_SECTIONS,
  getSettingsTier,
  type ExtensionsDetail,
  type SettingsSection,
} from "./SettingsSectionData";
import ConnectionSettings from "./ConnectionSettings";
import { ProjectPackageActions } from "../../features/projects/index.ts";
import ProjectWebdavActions from "../ProjectWebdavActions";
import type { SaveState } from "../../features/creation/index.ts";
import type { CreationProject } from "../../features/creation/index.ts";
import PlansSettings from "./PlansSettings";
import StorageOverview from "./StorageOverview";
import PreferencesBackup from "./PreferencesBackup";
import type { SkillRegistry } from "../../features/skills/index.ts";
import ExtensionsSettings from "./ExtensionsSettings";
import ShortcutsPanel from "../ShortcutsPanel";
import type { LocalWorkflowAccess } from "./LocalWorkflowSettings";
import SettingsScopeBar from "./SettingsScopeBar";
export { SETTINGS_SECTIONS } from "./SettingsSectionData";
export type { SettingsSection } from "./SettingsSectionData";

interface SettingsSectionsProps {
  section: SettingsSection;
  active?: boolean;
  onNavigate: (section: SettingsSection) => void;
  preferences: SettingsPreferences;
  onFeedback: (message: string) => void;
  saveState: SaveState;
  revision: number;
  flushBeforeSwitch: () => Promise<void>;
  projects: readonly CreationProject[];
  activeProject?: CreationProject;
  registry: SkillRegistry;
  extensionsDetail?: ExtensionsDetail;
  onExtensionsDetailChange: (detail?: ExtensionsDetail) => void;
  initialModelMethod?: ModelAccessChannel;
  workflows: LocalWorkflowAccess;
}

export default function SettingsSections({
  section,
  active = true,
  onNavigate,
  preferences,
  onFeedback,
  saveState,
  revision,
  flushBeforeSwitch,
  projects,
  activeProject,
  registry,
  extensionsDetail,
  onExtensionsDetailChange,
  initialModelMethod,
  workflows,
}: SettingsSectionsProps) {
  const item = SETTINGS_SECTIONS.find((entry) => entry.id === section);
  const usesStandardTitle = section !== "providers" && section !== "extensions";
  return (
    <div hidden={!active} data-settings-tier={getSettingsTier(section)}>
      {active && usesStandardTitle && (
        <div className="settings-page-title-row">
          <h2 className="settings-page-title" id="settings-section-title">
            {item?.label}
          </h2>
        </div>
      )}
      {active && usesStandardTitle && item?.description && (
        <p className="settings-section-intro settings-page-description">
          {item.description}
        </p>
      )}
      {active && usesStandardTitle && (
        <SettingsScopeBar
          section={section}
          projectName={activeProject?.name}
          onNavigate={onNavigate}
        />
      )}
      <div className="settings-section-body">
        {section === "extensions" ? (
          <ExtensionsSettings
            registry={registry}
            onFeedback={onFeedback}
            detail={extensionsDetail}
            onDetailChange={onExtensionsDetailChange}
          />
        ) : (
          <ConnectionSettings
            onNavigate={onNavigate}
            section={section}
            active={active}
            onFeedback={onFeedback}
            initialModelMethod={initialModelMethod}
            workflows={workflows}
            activeProject={activeProject}
          />
        )}
        {section === "usage" && (
          <PlansSettings projects={projects} saveState={saveState} />
        )}
        {section === "shortcuts" && <ShortcutsPanel embedded />}
        {section === "storage" && (
          <div className="settings-detail-stack">
            <StorageOverview projects={projects} saveState={saveState}>
              <ProjectPackageActions
                saveState={saveState}
                revision={revision}
                flushBeforeSwitch={flushBeforeSwitch}
              >
                <ProjectWebdavActions />
              </ProjectPackageActions>
            </StorageOverview>
            <PreferencesBackup
              preferences={preferences}
              onFeedback={onFeedback}
            />
          </div>
        )}
      </div>
    </div>
  );
}
