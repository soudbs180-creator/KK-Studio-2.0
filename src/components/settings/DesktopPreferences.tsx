import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import type { SettingsPreferences } from "../../domain/settings";
import { SettingRow, SettingsToggle } from "./SettingsControls";

export default function DesktopPreferences({
  preferences,
  onChange,
}: {
  preferences: SettingsPreferences;
  onChange: (patch: Partial<SettingsPreferences>) => void;
}) {
  const [startup, setStartup] = useState<boolean | null>(null);
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState("");
  const live = useRef(false);
  const pending = useRef(false);
  async function readOrChange(enabled?: boolean) {
    if (pending.current) return;
    pending.current = true;
    setChanging(true);
    try {
      const value = await invoke<boolean>("desktop_startup", {
        enabled: enabled ?? null,
      });
      if (live.current) {
        setStartup(value);
        setError("");
      }
    } catch (cause) {
      if (live.current) setError(String(cause));
    } finally {
      pending.current = false;
      if (live.current) setChanging(false);
    }
  }
  useEffect(() => {
    live.current = true;
    void readOrChange();
    return () => {
      live.current = false;
    };
  }, []);
  return (
    <>
      <SettingRow
        id="keep-running"
        title="关闭窗口后继续运行"
        description="关闭时最小化到任务栏。关闭此选项可在退出时选择保存并退出。"
      >
        <SettingsToggle
          id="keep-running"
          checked={Boolean(preferences.keepRunningOnClose)}
          onChange={(keepRunningOnClose) => onChange({ keepRunningOnClose })}
        />
      </SettingRow>
      <SettingRow
        id="autostart"
        title="开机启动"
        description="登录 Windows 时启动当前位置的 KK Design。"
      >
        <SettingsToggle
          id="autostart"
          checked={startup === true}
          disabledReason={
            changing
              ? "正在读取或保存 Windows 启动项"
              : startup === null
                ? "请先重新读取启动项"
                : undefined
          }
          onChange={(enabled) => void readOrChange(enabled)}
        />
      </SettingRow>
      {error && (
        <div role="alert">
          {error}{" "}
          <button
            type="button"
            className="settings-action secondary"
            disabled={changing}
            onClick={() => void readOrChange()}
          >
            重新读取
          </button>
        </div>
      )}
      <SettingRow
        id="task-awake"
        title="任务运行时防止休眠"
        description="运行创作任务时保持电脑唤醒，完成后恢复系统电源策略。"
      >
        <SettingsToggle
          id="task-awake"
          checked={Boolean(preferences.keepAwakeDuringTasks)}
          onChange={(keepAwakeDuringTasks) =>
            onChange({ keepAwakeDuringTasks })
          }
        />
      </SettingRow>
    </>
  );
}
