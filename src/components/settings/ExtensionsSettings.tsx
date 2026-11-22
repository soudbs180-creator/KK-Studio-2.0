import { useContext, useState } from "react";
import UiIcon, { type UiIconName } from "../UiIcon";
import { SettingsNavigationContext } from "./SettingsNavigationContext";
import type { SkillRegistry } from "../../features/skills/index.ts";
import { SettingRow } from "./SettingsControls";
import McpSettings from "./McpSettings";
import InboundMcpSettings from "./InboundMcpSettings.tsx";
import PluginManagerSettings from "./PluginManagerSettings";
import SkillsSettings from "./SkillsSettings";
import { PartnerRoles as PartnerRoles } from "../../features/partners/index.ts";

export type ExtensionsTab = "plugins" | "skills" | "partners";

const EXTENSION_TABS: {
  id: ExtensionsTab;
  label: string;
  icon: UiIconName;
}[] = [
  { id: "skills", label: "Skill", icon: "book-open" },
  { id: "plugins", label: "MCP", icon: "cable" },
  { id: "partners", label: "协作伙伴", icon: "user-round" },
];

/**
 * Extensions describe instructions, tools and specialist roles, not model connections.
 * Skill/MCP 深链接共享同一组件，页内分段控件支持键盘切换。
 */
export default function ExtensionsSettings({
  registry,
  onFeedback,
  defaultTab,
}: {
  registry: SkillRegistry;
  onFeedback: (message: string) => void;
  defaultTab?: ExtensionsTab;
}) {
  const [tab, setTab] = useState<ExtensionsTab | "canvas" | undefined>(
    defaultTab,
  );
  const { busy } = useContext(SettingsNavigationContext);

  if (!tab)
    return (
      <div
        className="pen-settings-groups"
        data-pencil-node="I9rjj"
        data-pencil-variant="T5PAc"
      >
        <section className="pen-settings-group">
          <h3>扩展管理</h3>
          <SettingRow
            id="extensions-skills"
            title="Skills"
            description="管理指令与能力包。"
          >
            <button
              type="button"
              className="settings-action secondary"
              onClick={() => setTab("skills")}
            >
              管理 Skills
            </button>
          </SettingRow>
          <SettingRow
            id="extensions-plugins"
            title="插件"
            description="查看已安装插件与授权范围。"
          >
            <button
              type="button"
              className="settings-action secondary"
              onClick={() => setTab("canvas")}
            >
              管理插件
            </button>
          </SettingRow>
          <SettingRow
            id="extensions-mcp"
            title="MCP 服务"
            description="填写服务配置后手动测试连接。"
          >
            <button
              type="button"
              className="settings-action secondary"
              onClick={() => setTab("plugins")}
            >
              管理服务
            </button>
          </SettingRow>
        </section>
        <section className="pen-settings-group">
          <h3>权限</h3>
          <SettingRow
            id="extensions-grants"
            title="插件权限"
            description="按插件查看授权范围。"
          >
            <button
              type="button"
              className="settings-action secondary"
              onClick={() => setTab("canvas")}
            >
              查看权限
            </button>
          </SettingRow>
        </section>
      </div>
    );

  const back = (
    <button
      type="button"
      className="settings-action secondary shortcut-back"
      disabled={busy}
      onClick={() => setTab(undefined)}
    >
      返回扩展管理
    </button>
  );
  if (tab === "canvas")
    return (
      <div className="settings-detail-stack">
        {back}
        <PluginManagerSettings onFeedback={onFeedback} />
      </div>
    );

  return (
    <div className="settings-extensions">
      {back}
      <div
        className="settings-ext-tabs"
        role="tablist"
        aria-label="Skill、MCP 与协作伙伴"
      >
        {EXTENSION_TABS.map((item, index) => {
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`settings-ext-tab-${item.id}`}
              aria-controls="settings-ext-panel"
              aria-selected={tab === item.id}
              tabIndex={tab === item.id ? 0 : -1}
              className={`settings-ext-tab${tab === item.id ? " is-active" : ""}`}
              disabled={busy}
              title={busy ? "扩展操作进行中，完成后可切换" : undefined}
              onClick={() => {
                if (!busy) setTab(item.id);
              }}
              onKeyDown={(event) => {
                if (busy) return;
                const count = EXTENSION_TABS.length;
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? count - 1
                      : event.key === "ArrowRight"
                        ? (index + 1) % count
                        : event.key === "ArrowLeft"
                          ? (index + count - 1) % count
                          : -1;
                if (next < 0) return;
                event.preventDefault();
                event.stopPropagation();
                setTab(EXTENSION_TABS[next].id);
                const buttons =
                  event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                    "[role='tab']",
                  );
                buttons?.item(next)?.focus();
              }}
            >
              <UiIcon name={item.icon} size={16} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <div
        id="settings-ext-panel"
        role="tabpanel"
        aria-labelledby={`settings-ext-tab-${tab}`}
      >
        {tab === "plugins" && (
          <div className="settings-detail-stack">
            <McpSettings onFeedback={onFeedback} />
            <InboundMcpSettings />
            <h3 className="settings-detail-label">画布插件</h3>
            <p className="settings-network-activity">
              在画布「添加节点 › 插件」中使用已启用插件；下方管理画布扩展。
            </p>
            <PluginManagerSettings onFeedback={onFeedback} />
          </div>
        )}
        {tab === "skills" && <SkillsSettings registry={registry} />}
        {tab === "partners" && <PartnerRoles onStatus={onFeedback} />}
      </div>
    </div>
  );
}
