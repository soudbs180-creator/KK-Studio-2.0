import { DesktopUpdateContext } from "../../runtime/desktopUpdate";
import { isTauri } from "@tauri-apps/api/core";
import { useContext, useEffect, useRef, useState } from "react";
import { compare, valid } from "semver";
import {
  appChannel,
  appChannelLabel,
  appPlatform,
  appVersion,
  desktopPackageVersion,
  formatBuildIdentityText,
  releasedAppVersion,
} from "../../runtime/appInfo";
import { SettingRow, SettingsToggle } from "./SettingsControls";
import SettingsExternalLink from "./SettingsExternalLink";
import OpenSourceAttributions from "./OpenSourceAttributions.tsx";

export type UpdateState =
  | "idle"
  | "checking"
  | "up_to_date"
  | "available"
  | "downloading"
  | "ready"
  | "error";

import {
  releaseEndpoint,
  releaseList,
  readNetworkTimeout,
} from "./releaseConnection";

export default function AppUpdatePage() {
  const desktop = useContext(DesktopUpdateContext);
  const [expanded, setExpanded] = useState(false);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [installer, setInstaller] = useState<{ url: string; name: string }>();
  const request = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    [],
  );
  async function check() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setChecking(true);
    setInstaller(undefined);
    setResult("");
    setError("");
    const timeout = window.setTimeout(
      () => controller.abort(),
      readNetworkTimeout() * 1000,
    );
    try {
      const response = await fetch(releaseEndpoint, {
        signal: controller.signal,
        cache: "no-store",
        credentials: "omit",
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const release = await response.json();
      if (
        typeof release.tag_name !== "string" ||
        !/^v?\d+\.\d+\.\d+$/.test(release.tag_name) ||
        !Array.isArray(release.assets)
      )
        throw new Error("发布记录格式异常");
      const tag = release.tag_name;
      const version = valid(tag);
      if (!version) throw new Error("版本号格式异常");
      if (request.current !== controller) return;
      const order = compare(version, desktopPackageVersion);
      if (isTauri() && order <= 0) {
        setResult("当前已是最新版本，无需更新。");
        return;
      }
      const file = release.assets.find((asset: { name?: string } | null) => {
        if (typeof asset?.name !== "string") return false;
        const match =
          /^KK[ ._-]Design[._-]v?(\d+\.\d+\.\d+)[_-]x64(?:-setup\.exe|\.msi)$/i.exec(
            asset.name,
          );
        return (
          asset.name === "KK.Design_x64-setup.exe" || match?.[1] === version
        );
      });
      if (!file) {
        setResult(
          `公开发布记录 ${tag}。该条目未提供 KK Design 的 Windows 安装包。`,
        );
      } else {
        setResult(
          order > 0
            ? `已发布 Windows 安装包 ${tag}，可下载。`
            : order === 0
              ? `Windows 安装包与当前桌面版本一致（${tag}）。`
              : `公开安装包 ${tag} 早于当前构建的桌面版本 ${desktopPackageVersion}。`,
        );
        if (order >= 0)
          setInstaller({
            name: file.name,
            url: `${releaseList}/download/${tag}/${encodeURIComponent(file.name)}`,
          });
      }
    } catch (cause) {
      if (request.current === controller)
        setError(
          cause instanceof Error && cause.message.startsWith("HTTP ")
            ? "发布服务返回 " + cause.message + "，可重试。"
            : "未能读取正式发布记录，请检查网络后重试。",
        );
    } finally {
      window.clearTimeout(timeout);
      if (request.current === controller) {
        request.current = null;
        setChecking(false);
      }
    }
  }
  return (
    <section
      aria-label="软件更新"
      className="pen-settings-page pen-update-page"
      data-pencil-node="pQjSj"
    >
      <h2 className="settings-page-title" id="settings-section-title">
        软件更新
      </h2>
      <p className="settings-page-description">检查、下载和安装分开进行。</p>
      <section className="pen-settings-group">
        <h3>当前版本</h3>
        <SettingRow
          id="release-version"
          title="版本信息"
          description={`${appPlatform()} · 当前版本 ${appVersion}（${appChannelLabel}${
            appChannel === "dev" && releasedAppVersion
              ? `，正式版 ${releasedAppVersion}`
              : ""
          }）`}
        >
          <button
            type="button"
            className="settings-action secondary"
            data-kk-action="settings.toggle-build-identity"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            查看版本
          </button>
        </SettingRow>
        {expanded && (
          <p className="settings-field-help" role="status">
            KK Design {appVersion}（{appChannelLabel}）· {appPlatform()} ·
            构建身份 {formatBuildIdentityText()}
          </p>
        )}
        <SettingRow
          id="release-check"
          title="检查更新"
          description="检查完成后显示是否有可用更新。"
        >
          <button
            type="button"
            disabled={checking || desktop?.busy}
            className="settings-action secondary"
            onClick={() => void (desktop ? desktop.check() : check())}
          >
            {checking || desktop?.busy ? "处理中…" : "检查更新"}
          </button>
        </SettingRow>
        {(desktop?.status || result) && (
          <p className="settings-field-help" role="status">
            {desktop?.status || result}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {desktop?.pendingVersion && (
          <button
            type="button"
            className="settings-action secondary"
            disabled={desktop.busy}
            onClick={() => void desktop.install()}
          >
            {desktop.ready ? "确认安装" : "下载并安装"}
          </button>
        )}
        {installer && (
          <SettingsExternalLink
            href={installer.url}
            download={installer.name}
            className="settings-action secondary"
          >
            下载 Windows 安装包
          </SettingsExternalLink>
        )}
        <OpenSourceAttributions />
      </section>
      <section className="pen-settings-group">
        <h3>更新偏好</h3>
        {isTauri() ? (
          <>
            <SettingRow
              id="automatic-checks"
              title="自动检查更新"
              description="启动时检查有无新版本。"
            >
              <SettingsToggle
                id="automatic-checks"
                checked={desktop?.preferences.autoCheck ?? false}
                disabledReason={desktop ? undefined : "此构建未启用签名更新。"}
                onChange={(value) => desktop?.setPreference("autoCheck", value)}
              />
            </SettingRow>
            <SettingRow
              id="automatic-downloads"
              title="自动下载更新"
              description="下载后仍需要你确认安装。"
            >
              <SettingsToggle
                id="automatic-downloads"
                checked={desktop?.preferences.autoDownload ?? false}
                disabledReason={desktop ? undefined : "此构建未启用签名更新。"}
                onChange={(value) =>
                  desktop?.setPreference("autoDownload", value)
                }
              />
            </SettingRow>
          </>
        ) : (
          <SettingRow
            id="release-install"
            title="下载与安装"
            description="由你选择安装包并确认安装。"
          >
            <span>手动</span>
          </SettingRow>
        )}
        <SettingRow
          id="release-notes"
          title="发布说明"
          description="版本变更与可下载的文件。"
        >
          <SettingsExternalLink
            href={releaseList}
            className="settings-action secondary"
          >
            查看正式发布记录
          </SettingsExternalLink>
        </SettingRow>
      </section>
    </section>
  );
}
