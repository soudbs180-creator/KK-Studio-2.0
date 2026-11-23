import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect, useRef } from "react";
import {
  readCurrentSettings,
  type SettingsPreferences,
} from "../domain/settings";

export function useTaskWakeLock(running: boolean) {
  const requested = useRef(false);
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    if (!isTauri()) return;
    let current = true;
    function request(active: boolean) {
      if (active === requested.current) return;
      requested.current = active;
      queue.current = queue.current
        .then(async () => {
          if (active && !current) return;
          await invoke("desktop_task_awake", { active });
        })
        .catch((error) => console.warn("无法更新 Windows 电源请求", error));
    }
    function sync(event?: Event) {
      const preferences =
        (event as CustomEvent<SettingsPreferences> | undefined)?.detail ??
        readCurrentSettings();
      request(running && preferences.keepAwakeDuringTasks === true);
    }
    sync();
    window.addEventListener("kk:settings-changed", sync);
    return () => {
      current = false;
      window.removeEventListener("kk:settings-changed", sync);
      if (running) request(false);
    };
  }, [running]);
}
