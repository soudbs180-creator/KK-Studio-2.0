import { isTauri } from "@tauri-apps/api/core";
import platformVersions from "../../config/platform-versions.json" with { type: "json" };

const versionMeta = platformVersions as typeof platformVersions & {
  channel?: string;
  released?: { desktop?: string; web?: string; mobile?: string };
};

export const desktopPackageVersion = platformVersions.desktop;
export const appVersion = isTauri()
  ? platformVersions.desktop
  : platformVersions.web;
export const appChannel: "dev" | "release" =
  versionMeta.channel === "release" ? "release" : "dev";
export const appChannelLabel = appChannel === "release" ? "正式版" : "开发版";
export const releasedAppVersion = isTauri()
  ? versionMeta.released?.desktop
  : versionMeta.released?.web;
export const appVersionBadge = `v${appVersion} ${appChannelLabel}`;
export const windowsInstallerFilename = "KK.Design_x64-setup.exe";
export const releaseRepository =
  import.meta.env?.VITE_KK_RELEASE_REPOSITORY ||
  "soudbs180-creator/KK-Studio-2.0";
export const windowsInstallerUrl = `https://github.com/${releaseRepository}/releases/latest/download/${windowsInstallerFilename}`;
export function appPlatform() {
  return isTauri() ? "桌面客户端" : "浏览器版";
}
