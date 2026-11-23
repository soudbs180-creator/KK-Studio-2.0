import { invoke, isTauri } from "@tauri-apps/api/core";
import { ask, message } from "@tauri-apps/plugin-dialog";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { createContext, useCallback, useEffect, useRef, useState } from "react";
import { installDesktopUpdate } from "./desktopInstall";
import { BROWSER_STORAGE_KEYS } from "./storage-contract";

const key = BROWSER_STORAGE_KEYS.desktopUpdate;
type Preference = "autoCheck" | "autoDownload";
type Preferences = Record<Preference, boolean>;
type Controls = {
  busy: boolean;
  status: string;
  pendingVersion?: string;
  ready: boolean;
  preferences: Preferences;
  setPreference: (name: Preference, value: boolean) => void;
  check: () => Promise<void>;
  install: () => Promise<void>;
};

export const DesktopUpdateContext = createContext<Controls | null>(null);

function readPreferences(): Preferences {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "{}");
    return {
      autoCheck: value?.autoCheck !== false,
      autoDownload: value?.autoDownload === true,
    };
  } catch {
    return { autoCheck: true, autoDownload: false };
  }
}

export function useDesktopUpdate(
  saveChanges: () => Promise<void>,
): Controls | null {
  const save = useRef(saveChanges);
  save.current = saveChanges;
  const active = useRef(false);
  const pending = useRef<{ update: Update; downloaded: boolean }>();
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [preferences, setPreferences] = useState(readPreferences);
  const preferencesRef = useRef(preferences);
  const [pendingVersion, setPendingVersion] = useState<string>();
  const [ready, setReady] = useState(false);

  const run = useCallback(async () => {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setStatus("正在检查更新…");
    try {
      const previous = pending.current;
      pending.current = undefined;
      setPendingVersion(undefined);
      setReady(false);
      await previous?.update.close();
      const update = await check({ timeout: 15000 });
      if (!update) {
        setStatus("当前已是最新版本，无需更新。");
        return;
      }
      const candidate = { update, downloaded: false };
      pending.current = candidate;
      setPendingVersion(update.version);
      setStatus(`发现 KK Design ${update.version}。`);
      if (preferencesRef.current.autoDownload) {
        setStatus("正在下载并验证签名…");
        await update.download();
        candidate.downloaded = true;
        setReady(true);
        setStatus(`KK Design ${update.version} 已下载，等待确认安装。`);
      }
    } catch (error) {
      setStatus(`更新未完成。${String(error)}`);
    } finally {
      active.current = false;
      setBusy(false);
    }
  }, []);

  async function install() {
    if (active.current || !pending.current) return;
    const candidate = pending.current;
    const { update } = candidate;
    active.current = true;
    setBusy(true);
    try {
      const accepted = await ask(
        `将 KK Design 升级到 ${update.version} 并重新启动？`,
        {
          title: "KK Design 软件更新",
          okLabel: "安装更新",
          cancelLabel: "稍后",
        },
      );
      if (!accepted) return;
      setStatus(candidate.downloaded ? "正在准备安装…" : "正在下载并验证签名…");
      await installDesktopUpdate(
        update,
        async () => {
          await save.current();
          setStatus("正在安装更新…");
        },
        candidate.downloaded,
      );
      pending.current = undefined;
      setPendingVersion(undefined);
      setReady(false);
      await update.close();
    } catch (error) {
      const reason = `更新未完成。${String(error)}`;
      setStatus(reason);
      await message(reason, { title: "KK Design 软件更新", kind: "error" });
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!isTauri()) return;
    let live = true;
    void invoke<boolean>("desktop_update_enabled")
      .then((value) => {
        if (!live || !value) return;
        setEnabled(true);
        if (preferencesRef.current.autoCheck) void run();
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [run]);

  return enabled
    ? {
        busy,
        status,
        pendingVersion,
        ready,
        preferences,
        check: run,
        install,
        setPreference: (name, value) => {
          const next = { ...preferencesRef.current, [name]: value };
          try {
            localStorage.setItem(key, JSON.stringify(next));
            preferencesRef.current = next;
            setPreferences(next);
          } catch {
            setStatus("无法保存更新偏好，请重试。");
          }
        },
      }
    : null;
}
