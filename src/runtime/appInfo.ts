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
export interface AppBuildIdentity {
  readonly branch: string;
  readonly commitSha: string;
  readonly shortSha: string;
  readonly dirty: boolean;
  readonly penShortSha: string;
  readonly builtAt: string;
}

const FALLBACK_BUILD_IDENTITY: AppBuildIdentity = {
  branch: "unknown",
  commitSha: "",
  shortSha: "dev",
  dirty: false,
  penShortSha: "",
  builtAt: "",
};

export const appBuildIdentity: AppBuildIdentity =
  typeof __KK_BUILD_IDENTITY__ === "object" && __KK_BUILD_IDENTITY__ !== null
    ? __KK_BUILD_IDENTITY__
    : FALLBACK_BUILD_IDENTITY;

export function formatBuildIdentityText(
  identity: AppBuildIdentity = appBuildIdentity,
): string {
  const dirtySuffix = identity.dirty ? "+dirty" : "";
  const penPart = identity.penShortSha ? ` · pen:${identity.penShortSha}` : "";
  return `${identity.branch}@${identity.shortSha}${dirtySuffix}${penPart}`;
}

export function appPlatform() {
  return isTauri() ? "桌面客户端" : "浏览器版";
}
