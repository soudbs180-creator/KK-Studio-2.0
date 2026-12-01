import { useState } from "react";
import UiIcon from "../UiIcon";
import {
  getVisibleSettingsNavGroups,
  type SettingsSection,
} from "./SettingsSectionData";

export default function SettingsSidebar({
  section,
  busy,
  onSelect,
  compactWeb = false,
}: {
  section: SettingsSection;
  busy: boolean;
  onSelect: (section: SettingsSection) => void;
  compactWeb?: boolean;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLocaleLowerCase();
  const groups = getVisibleSettingsNavGroups()
    .map((group) => ({
      ...group,
      items: group.items
        .map((item) => ({
          ...item,
          displayLabel: compactWeb
            ? (compactLabels[item.id] ?? item.label)
            : item.label,
        }))
        .filter((item) =>
          `${item.displayLabel} ${item.label} ${item.description ?? ""}`
            .toLocaleLowerCase()
            .includes(needle),
        ),
    }))
    .filter((group) => group.items.length);
  return (
    <aside
      className="settings-sidebar"
      data-pencil-node={compactWeb ? undefined : "BnwUr"}
    >
      <h1 id="settings-dialog-title">设置</h1>
      <label className="settings-nav-search">
        <UiIcon name="search" size={16} />
        <input
          type="search"
          aria-label="搜索设置"
          placeholder="搜索设置"
          value={query}
          disabled={busy}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <nav
        className="settings-nav"
        aria-label="设置分类"
        data-pencil-node={compactWeb ? "JoDyB" : undefined}
      >
        {groups.map((group) => (
          <div
            key={group.tier}
            className="settings-nav-group"
            role="group"
            aria-label={group.label}
            data-settings-tier={group.tier}
          >
            <span className="settings-nav-group-label" aria-hidden="true">
              {group.label}
            </span>
            {group.items.map((item) => (
              <button
                key={item.id}
                data-section-id={item.id}
                data-pencil-node={
                  item.id === "providers"
                    ? "jBDjR"
                    : item.id === "general"
                      ? "AmALS"
                      : undefined
                }
                type="button"
                className={`settings-nav-item${section === item.id ? " is-active" : ""}`}
                aria-current={section === item.id ? "page" : undefined}
                data-kk-action={`settings-nav-${item.id}`}
                data-initial-focus={section === item.id || undefined}
                disabled={busy}
                title={busy ? "连接操作进行中，完成后可切换设置" : undefined}
                onClick={() => onSelect(item.id)}
              >
                <span>{item.displayLabel}</span>
              </button>
            ))}
          </div>
        ))}
        {!groups.length && <p role="status">没有匹配的设置</p>}
      </nav>
    </aside>
  );
}

const compactLabels: Partial<Record<SettingsSection, string>> = {
  shortcuts: "快捷键",
  extensions: "扩展与工具",
};
