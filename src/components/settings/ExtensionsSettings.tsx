import { useContext } from "react";
import type { SkillRegistry } from "../../features/skills/index.ts";
import UiIcon from "../UiIcon";
import { SettingsNavigationContext } from "./SettingsNavigationContext";
import type { ExtensionsDetail } from "./SettingsSectionData";
import { SettingRow, SettingsToggle } from "./SettingsControls";
import McpSettings from "./McpSettings";
import InboundMcpSettings from "./InboundMcpSettings";
import PluginManagerSettings from "./PluginManagerSettings";
import SkillsSettings from "./SkillsSettings";

export default function ExtensionsSettings({
  registry,
  onFeedback,
  detail,
  onDetailChange,
}: {
  registry: SkillRegistry;
  onFeedback: (message: string) => void;
  detail?: ExtensionsDetail;
  onDetailChange: (detail?: ExtensionsDetail) => void;
}) {
  const { busy } = useContext(SettingsNavigationContext);

  if (!detail)
    return (
      <div className="extensions-settings-overview" data-pencil-node="I9rjj">
        <header className="extensions-settings-heading">
          <h2 className="settings-page-title" id="settings-section-title">
            扩展与工具
          </h2>
          <button
            type="button"
            className="settings-info-hint-trigger"
            aria-label="配置 MCP 连接"
            data-pencil-node="azFyg"
            data-kk-action="settings.extensions.mcp"
            onClick={() => onDetailChange("mcp")}
          >
            <UiIcon name="link" size={16} />
          </button>
        </header>
        <p className="settings-section-intro">
          只连接你信任的扩展，授权范围在连接前确认。
        </p>
        <section className="pen-settings-group">
          <h3>扩展管理</h3>
          <SettingRow
            id="extensions-skills"
            title="技能"
            description="管理指令与能力包。"
          >
            <button
              type="button"
              className="settings-action secondary"
              data-kk-action="settings.extensions.skills"
              onClick={() => onDetailChange("skills")}
            >
              管理技能
            </button>
          </SettingRow>
          <SettingRow
            id="extensions-plugins"
            title="插件"
            description="管理已添加服务、连接设置与工具权限。"
          >
            <button
              type="button"
              className="settings-action secondary"
              data-kk-action="settings.extensions.plugins"
              onClick={() => onDetailChange("plugins")}
            >
              管理插件
            </button>
          </SettingRow>
        </section>
        <section className="pen-settings-group">
          <h3>权限</h3>
          <SettingRow
            id="extensions-confirm"
            title="运行前询问"
            description="敏感操作始终需要明确授权。"
          >
            <SettingsToggle
              id="extensions-confirm"
              checked
              disabledReason="工具调用始终需要确认。"
            />
          </SettingRow>
        </section>
      </div>
    );

  return (
    <div className="settings-detail-stack">
      <h2 className="settings-page-title" id="settings-section-title">
        扩展与工具
      </h2>
      <button
        type="button"
        className="settings-action secondary shortcut-back"
        data-kk-action="settings.extensions.back"
        disabled={busy}
        onClick={() => onDetailChange(undefined)}
      >
        返回扩展管理
      </button>
      {detail === "skills" && (
        <>
          <h3 className="settings-detail-label">技能管理</h3>
          <SkillsSettings registry={registry} />
        </>
      )}
      {detail === "plugins" && (
        <>
          <SettingRow
            id="extensions-mcp"
            title="MCP 连接与权限"
            description="管理工具服务、连接状态与授权范围。"
          >
            <button
              type="button"
              className="settings-action secondary"
              data-kk-action="settings.plugins.mcp"
              disabled={busy}
              onClick={() => onDetailChange("mcp")}
            >
              连接设置
            </button>
          </SettingRow>
          <PluginManagerSettings onFeedback={onFeedback} />
        </>
      )}
      {detail === "mcp" && (
        <>
          <h3 className="settings-detail-label">MCP 服务</h3>
          <McpSettings onFeedback={onFeedback} />
          <InboundMcpSettings />
        </>
      )}
    </div>
  );
}
