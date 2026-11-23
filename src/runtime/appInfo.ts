import { isTauri } from "@tauri-apps/api/core";
import platformVersions from "../../config/platform-versions.json" with { type: "json" };

export const desktopPackageVersion = platformVersions.desktop;
export const appVersion = isTauri()
  ? platformVersions.desktop
  : platformVersions.web;
export const windowsInstallerFilename = "KK.Design_x64-setup.exe";
export const releaseRepository =
  import.meta.env?.VITE_KK_RELEASE_REPOSITORY ||
  "soudbs180-creator/KK-Studio-2.0";
export const windowsInstallerUrl = `https://github.com/${releaseRepository}/releases/latest/download/${windowsInstallerFilename}`;
export function appPlatform() {
  return isTauri() ? "桌面客户端" : "浏览器版";
}
