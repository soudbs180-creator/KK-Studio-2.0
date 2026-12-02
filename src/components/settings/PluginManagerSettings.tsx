import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { SettingsNavigationContext } from "./SettingsNavigationContext";
import { useSettingsNavigationBusy } from "./useSettingsBusy";
import { pluginLoader } from "../../features/plugins/index.ts";
import { pluginStore } from "../../features/plugins/index.ts";
import { confirmAction } from "../../runtime/confirmAction";
import "./plugin-manager.css";
import RuntimeExtensionSettings from "./RuntimeExtensionSettings.tsx";
import { Input, Button } from "../ui";

/** 设置中心 · 插件管理：安装（URL）、更新、卸载、启停。 */
export default function PluginManagerSettings({
  onFeedback,
}: {
  onFeedback: (message: string) => void;
}) {
  const state = useSyncExternalStore(
    pluginStore.subscribe,
    pluginStore.getState,
  );
  const { busy } = useContext(SettingsNavigationContext);
  const setBusy = useSettingsNavigationBusy();
  const request = useRef<AbortController | null>(null);
  useLayoutEffect(
    () => setBusy(state.busy.length > 0),
    [state.busy.length, setBusy],
  );
  useEffect(
    () => () => {
      request.current?.abort("unmounted");
      setBusy(false);
    },
    [setBusy],
  );
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function install(): Promise<void> {
    if (busy || pluginStore.getState().busy.length > 0) return;
    const target = url.trim();
    if (!target) {
      onFeedback("请输入插件 bundle 地址（ESM .js）。");
      return;
    }
    if (!/^https:\/\//i.test(target)) {
      setError("仅支持 HTTPS 插件地址");
      return;
    }
    const id = target.split("/").pop()?.split("?")[0] || "plugin";
    const controller = new AbortController();
    request.current = controller;
    pluginStore.setBusy(id, true);
    setError(null);
    try {
      const plugin = await pluginLoader.installFromUrl(target, {
        signal: controller.signal,
      });
      pluginStore.setError(null);
      setUrl("");
      onFeedback(`已安装并启用插件：${plugin.name} ${plugin.version}`);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "安装失败";
      setError(message);
      pluginStore.setError(message);
    } finally {
      if (request.current === controller) request.current = null;
      pluginStore.setBusy(id, false);
    }
  }

  async function toggle(pluginId: string, enabled: boolean): Promise<void> {
    const record = state.plugins.find((item) => item.id === pluginId);
    if (!record || busy || pluginStore.getState().busy.length > 0) return;
    const controller = new AbortController();
    request.current = controller;
    pluginStore.setBusy(pluginId, true);
    setError(null);
    try {
      await pluginLoader.setPluginEnabled(record, !enabled, controller.signal);
      onFeedback(enabled ? "插件已停用" : "插件已启用");
    } catch (cause) {
      pluginStore.setError(cause instanceof Error ? cause.message : "切换失败");
    } finally {
      if (request.current === controller) request.current = null;
      pluginStore.setBusy(pluginId, false);
    }
  }

  async function update(pluginId: string): Promise<void> {
    const record = state.plugins.find((item) => item.id === pluginId);
    if (
      !record ||
      record.local ||
      busy ||
      pluginStore.getState().busy.length > 0
    )
      return;
    const controller = new AbortController();
    request.current = controller;
    pluginStore.setBusy(pluginId, true);
    setError(null);
    try {
      const plugin = await pluginLoader.updatePlugin(record, controller.signal);
      onFeedback(`插件已更新：${plugin.name} ${plugin.version}`);
    } catch (cause) {
      pluginStore.setError(cause instanceof Error ? cause.message : "更新失败");
    } finally {
      if (request.current === controller) request.current = null;
      pluginStore.setBusy(pluginId, false);
    }
  }

  async function uninstall(pluginId: string): Promise<void> {
    const record = state.plugins.find((item) => item.id === pluginId);
    if (!record || busy || pluginStore.getState().busy.length > 0) return;
    pluginStore.setBusy(pluginId, true);
    setError(null);
    try {
      if (!(await confirmAction(`确认卸载插件 ${record.name} 吗？`))) return;
      pluginLoader.uninstallPlugin(pluginId);
      onFeedback("插件已卸载");
    } catch (cause) {
      pluginStore.setError(cause instanceof Error ? cause.message : "卸载失败");
    } finally {
      pluginStore.setBusy(pluginId, false);
    }
  }

  return (
    <div className="plugin-manager">
      <h3 className="settings-detail-label">已安装插件</h3>
      {state.busy.length > 0 && <p role="status">插件操作中，请稍候…</p>}
      {request.current && state.busy.length > 0 && (
        <button
          type="button"
          className="settings-action secondary"
          disabled={request.current.signal.aborted}
          onClick={() => request.current?.abort("user")}
        >
          停止等待插件操作
        </button>
      )}
      {state.plugins.length === 0 && (
        <div className="settings-empty-state">
          <strong>暂无插件</strong>
          <p>
            本地插件随应用启动自动发现（public/plugins）；也可从下方粘贴 ESM
            插件地址安装。
          </p>
        </div>
      )}
      <div className="plugin-manager-list">
        {state.plugins.map((record) => (
          <div key={record.id} className="plugin-manager-row">
            <div className="plugin-manager-info">
              <strong>{record.name}</strong>
              <span>
                {record.version}
                {record.local ? " · 本地" : " · 远程"}
                {record.enabled ? " · 已启用" : " · 已停用"}
              </span>
              {record.description && <p>{record.description}</p>}
              {record.manifest && (
                <p>
                  授权范围：
                  {record.grantedPermissions?.join("、") || "未授予额外权限"}
                </p>
              )}
            </div>
            <div className="plugin-manager-actions">
              <button
                type="button"
                role="switch"
                aria-checked={record.enabled}
                disabled={busy || state.busy.length > 0}
                className="settings-toggle"
                aria-label={`${record.enabled ? "停用" : "启用"} ${record.name}`}
                onClick={() => void toggle(record.id, record.enabled)}
              >
                <span aria-hidden="true" />
              </button>
              {!record.local && (
                <button
                  type="button"
                  className="settings-action"
                  disabled={busy || state.busy.length > 0}
                  onClick={() => void update(record.id)}
                >
                  更新
                </button>
              )}
              <button
                type="button"
                className="settings-action settings-danger-button"
                disabled={busy || state.busy.length > 0}
                onClick={() => void uninstall(record.id)}
              >
                卸载
              </button>
            </div>
          </div>
        ))}
        <RuntimeExtensionSettings
          busy={busy || state.busy.length > 0}
          onFeedback={onFeedback}
        />
      </div>
      <div className="plugin-manager-url-card">
        <h3 className="settings-detail-label">从 URL 安装</h3>
        <p className="plugin-manager-trust-note">
          远程插件会以应用权限运行。请仅安装你信任的 HTTPS 插件地址。
        </p>
        <div className="plugin-manager-install">
          <Input
            aria-label="插件地址"
            disabled={busy || state.busy.length > 0}
            placeholder="https://example.com/plugin.js"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void install();
              }
            }}
          />
          <Button
            type="button"
            className="settings-action"
            onClick={() => void install()}
            disabled={busy || !url.trim() || state.busy.length > 0}
          >
            安装
          </Button>
        </div>
        {(error || state.error) && (
          <p className="settings-network-error" role="alert">
            {error || state.error}
          </p>
        )}
      </div>
    </div>
  );
}
