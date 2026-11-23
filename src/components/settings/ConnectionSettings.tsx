import type { CreationProject } from "../../features/creation/index.ts";
import type { ModelAccessChannel } from "../../domain/modelAccessChannels.ts";
import type { SettingsSection } from "./SettingsSectionData";
import ModelAccessEntry from "./ModelAccessEntry";
import MemorySettingsSection from "./MemorySettingsSection";
import NetworkSettingsPage from "./NetworkSettingsPage";
import SecuritySettings from "./SecuritySettings";
import ProfileUsagePage from "./ProfileUsagePage";
import AppUpdatePage from "./AppUpdatePage";
import ShortcutsManagementPage from "./ShortcutsManagementPage";
import type { LocalWorkflowAccess } from "./LocalWorkflowSettings";

export default function ConnectionSettings({
  section,
  onNavigate,
  active = true,
  onFeedback,
  initialModelMethod,
  workflows,
  activeProject,
}: {
  section: SettingsSection;
  onNavigate: (section: SettingsSection) => void;
  active?: boolean;
  onFeedback: (message: string) => void;
  initialModelMethod?: ModelAccessChannel;
  workflows: LocalWorkflowAccess;
  activeProject?: CreationProject;
}) {
  if (section === "providers")
    return (
      <ModelAccessEntry
        active={active}
        onFeedback={onFeedback}
        initialMethod={initialModelMethod}
        workflows={workflows}
      />
    );
  if (section === "memory")
    return (
      <MemorySettingsSection
        onFeedback={onFeedback}
        activeProject={activeProject}
      />
    );
  if (section === "security")
    return <SecuritySettings onNavigate={onNavigate} />;
  if (section === "account") return <ProfileUsagePage />;
  if (section === "updates") return <AppUpdatePage />;
  if (section === "shortcuts") return <ShortcutsManagementPage />;

  if (section === "network")
    return (
      <NetworkSettingsPage
        active={active}
        onModels={() => onNavigate("providers")}
        onFeedback={onFeedback}
      />
    );

  return null;
}
