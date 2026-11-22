import { useEffect, useState } from "react";
import type { ShortcutDefinition } from "../../features/settings/index.ts";
import {
  getShortcuts,
  resetShortcut,
  resetToDefaults,
  updateShortcut,
} from "../../features/settings/index.ts";
import { SettingRow } from "./SettingsControls";
import { confirmAction } from "../../runtime/confirmAction";
import KeystrokeRecorder from "./KeystrokeRecorder";

const SCOPE_TITLES = {
  global: "全局快捷键",
  composer: "输入与创作",
  canvas: "画布操作",
};
export default function ShortcutsManagementPage() {
  const [shortcuts, setShortcuts] =
    useState<ShortcutDefinition[]>(getShortcuts);
  const [editing, setEditing] = useState(false);
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    function refresh() {
      setShortcuts(getShortcuts());
    }
    window.addEventListener("kk:shortcuts-changed", refresh);
    return () => window.removeEventListener("kk:shortcuts-changed", refresh);
  }, []);

  function handleSave(id: string, newKeys: string[]) {
    const res = updateShortcut(id, newKeys);
    if (res.success) {
      setShortcuts(getShortcuts());
      setFeedback("快捷键已更新生效");
      setTimeout(() => setFeedback(null), 2500);
    }
  }

  function handleResetOne(id: string) {
    resetShortcut(id);
    setShortcuts(getShortcuts());
    setFeedback("已恢复默认快捷键");
    setTimeout(() => setFeedback(null), 2500);
  }

  async function handleResetAll() {
    if (
      !(await confirmAction("恢复所有默认快捷键？你的自定义组合键将被重置。"))
    )
      return;
    resetToDefaults();
    setShortcuts(getShortcuts());
    setFeedback("已恢复所有快捷键至官方默认配置");
    setTimeout(() => setFeedback(null), 2500);
  }

  const filtered = shortcuts
    .filter((s) => s.id !== "global.newSession")
    .filter(
      (s) =>
        s.name.includes(search) ||
        s.description.includes(search) ||
        s.currentKeys.join("+").toLowerCase().includes(search.toLowerCase()),
    );

  const scopes = ["global", "composer", "canvas"] as const;

  return (
    <div
      className="pen-settings-page"
      data-pencil-node="J3SeF"
      data-pencil-variant="j9QQOQ"
    >
      <h2 className="settings-page-title" id="settings-section-title">
        {editing ? "快捷键管理" : "快捷键"}
      </h2>
      {!editing ? (
        <>
          <p className="settings-section-intro settings-page-description">
            点击右侧按键组合直接修改。冲突时保留原有绑定。
          </p>
          <section className="pen-settings-group shortcut-common">
            <h3>常用操作</h3>
            {["global.openSettings", "global.search", "canvas.undo"]
              .map((id) => shortcuts.find((shortcut) => shortcut.id === id))
              .filter((shortcut) => shortcut !== undefined)
              .map((shortcut) => (
                <SettingRow
                  key={shortcut.id}
                  id={shortcut.id}
                  title={shortcut.name}
                  description={shortcut.description}
                >
                  <KeystrokeRecorder
                    name={shortcut.name}
                    shortcutId={shortcut.id}
                    scope={shortcut.scope}
                    currentKeys={shortcut.currentKeys}
                    onSave={(keys) => handleSave(shortcut.id, keys)}
                  />
                </SettingRow>
              ))}
          </section>
          <section className="pen-settings-group">
            <h3>自定义</h3>
            <SettingRow
              id="shortcut-custom"
              title="快捷键管理"
              description="查看所有操作与自定义组合键。"
            >
              <button
                type="button"
                className="settings-action secondary"
                onClick={() => setEditing(true)}
              >
                编辑快捷键
              </button>
            </SettingRow>
            <SettingRow
              id="shortcut-reset"
              title="恢复默认"
              description="仅重置快捷键，需要再次确认。"
            >
              <button
                type="button"
                className="settings-action secondary"
                onClick={handleResetAll}
              >
                恢复默认
              </button>
            </SettingRow>
          </section>
        </>
      ) : (
        <>
          <button
            className="settings-action secondary shortcut-back"
            type="button"
            onClick={() => {
              setEditing(false);
              setSearch("");
            }}
          >
            返回快捷键
          </button>
          <div className="shortcut-search-row">
            <input
              type="search"
              aria-label="搜索快捷键"
              placeholder="搜索快捷键..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="settings-search-input kk-control-box"
            />
            <button
              type="button"
              className="settings-action secondary"
              onClick={handleResetAll}
            >
              恢复默认
            </button>
          </div>
          {!filtered.length && <p role="status">没有匹配的快捷键</p>}
          {scopes.map((scope) => {
            const items = filtered.filter((s) => s.scope === scope);
            if (!items.length) return null;
            return (
              <section key={scope} className="settings-general-section">
                <h3 className="settings-general-heading">
                  {SCOPE_TITLES[scope]}
                </h3>
                {items.map((shortcut) => (
                  <div
                    key={shortcut.id}
                    className="settings-info-row shortcut-binding"
                  >
                    <span title={shortcut.description}>{shortcut.name}</span>
                    <KeystrokeRecorder
                      name={shortcut.name}
                      shortcutId={shortcut.id}
                      scope={shortcut.scope}
                      currentKeys={shortcut.currentKeys}
                      onSave={(keys) => handleSave(shortcut.id, keys)}
                      onReset={
                        shortcut.currentKeys.join("+") !==
                        shortcut.defaultKeys.join("+")
                          ? () => handleResetOne(shortcut.id)
                          : undefined
                      }
                    />
                  </div>
                ))}
              </section>
            );
          })}
        </>
      )}
      {feedback && <p role="status">{feedback}</p>}
    </div>
  );
}
