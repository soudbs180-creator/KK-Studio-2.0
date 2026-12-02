import {
  getSettingsTier,
  type SettingsSection,
  type SettingsTier,
} from "./SettingsSectionData";

const TIER_SCOPE_META: Record<
  SettingsTier,
  { scope: "global" | "workspace" | "system"; summary: string }
> = {
  essentials: {
    scope: "global",
    summary: "全局默认生效 · 所有工作区与项目共享",
  },
  account: {
    scope: "global",
    summary: "本机身份与额度统计 · 不上传云端",
  },
  advanced: {
    scope: "workspace",
    summary: "工作空间生效 · 支持按当前项目独立选择模型与记忆范围",
  },
  system: {
    scope: "system",
    summary: "本机系统级生效 · 仅作用于当前客户端与本机存储",
  },
};

const SCOPE_TARGET_SECTION: Record<
  "global" | "workspace" | "system",
  SettingsSection
> = {
  global: "general",
  workspace: "providers",
  system: "storage",
};

export default function SettingsScopeBar({
  section,
  projectName,
  onNavigate,
}: {
  section: SettingsSection;
  projectName?: string;
  onNavigate?: (section: SettingsSection) => void;
}) {
  const tier = getSettingsTier(section) ?? "essentials";
  const meta = TIER_SCOPE_META[tier];
  const activeProjectLabel =
    projectName && projectName.trim() ? projectName.trim() : "未打开项目";
  const scopes: Array<{
    id: "global" | "workspace" | "system";
    label: string;
  }> = [
    { id: "global", label: "全局默认" },
    {
      id: "workspace",
      label: `工作空间${meta.scope === "workspace" ? ` · ${activeProjectLabel}` : ""}`,
    },
    { id: "system", label: "本机系统" },
  ];

  return (
    <div
      className="settings-scope-bar"
      role="note"
      aria-label="设置生效范围"
      data-pencil-node="gpP98"
      data-scope={meta.scope}
    >
      <div
        className="settings-scope-pills"
        aria-hidden={!onNavigate ? "true" : undefined}
      >
        {scopes.map((entry) =>
          onNavigate ? (
            <button
              key={entry.id}
              type="button"
              className={`settings-scope-pill${meta.scope === entry.id ? " is-active" : ""}`}
              aria-pressed={meta.scope === entry.id}
              onClick={() => {
                if (meta.scope !== entry.id)
                  onNavigate(SCOPE_TARGET_SECTION[entry.id]);
              }}
            >
              {entry.label}
            </button>
          ) : (
            <span
              key={entry.id}
              className={`settings-scope-pill${meta.scope === entry.id ? " is-active" : ""}`}
            >
              {entry.label}
            </span>
          ),
        )}
      </div>
      <span className="settings-scope-summary">{meta.summary}</span>
    </div>
  );
}
