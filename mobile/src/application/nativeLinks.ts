import {
  LINK_ERROR_PATH,
  WORKSPACE_GROUP,
  allowedMobileLink,
} from "./mobileRoutes.ts";
import type { MobileSnapshot } from "../core/mobileModel.ts";
export interface LinkOwnership {
  tasks: Set<string>;
  assets: Set<string>;
  connections: Set<string>;
  library?: Set<string>;
  messages?: Set<string>;
  projects?: Set<string>;
}
let ownership: LinkOwnership = {
  tasks: new Set(),
  assets: new Set(),
  connections: new Set(),
};
export function getNativeLinkOwnership(): LinkOwnership {
  return ownership;
}
export function updateLinkOwnership(snapshot?: MobileSnapshot | null): void {
  ownership = {
    tasks: new Set(snapshot?.projects.flatMap((p) => p.tasks.map((t) => t.id))),
    assets: new Set(snapshot?.assets.map((a) => a.id)),
    connections: new Set(snapshot?.connections.map((c) => c.id)),
    library: new Set(snapshot?.library?.map((e) => e.id)),
    projects: new Set(snapshot?.projects.map((p) => p.id)),
    messages: new Set(
      snapshot?.projects.flatMap((p) => p.messages.map((m) => m.id)),
    ),
  };
}
function devOrigin(url: URL): boolean {
  return (
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1", "10.0.2.2", "[::1]"].includes(url.hostname) &&
    url.port === "8081" &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash
  );
}
/** Native URI ingress: native decodeURIComponent once, never decode-uri-component's recovery decoder. */
export function safeNativePath(
  path: string,
  owned: LinkOwnership,
  development = false,
): string {
  try {
    if (
      typeof path !== "string" ||
      path.length > 2048 ||
      /[\u0000-\u0020\u007f\\]/.test(path) ||
      /%(?![0-9a-fA-F]{2})/.test(path)
    )
      return LINK_ERROR_PATH;
    const launcher = path.match(
      /^(?:kkstudio-mobile|exp\+kk-studio-mobile):\/\/expo-development-client\/\?url=([^&]+)$/,
    );
    if (launcher) {
      if (!development) return LINK_ERROR_PATH;
      const target = new URL(decodeURIComponent(launcher[1]));
      return devOrigin(target) &&
        (target.pathname === "/" || target.pathname === "")
        ? "/"
        : LINK_ERROR_PATH;
    }
    const decoded = decodeURIComponent(path);
    if (/[?#%\\]/.test(decoded) || /(^|\/)\.\.?(\/|$)/.test(decoded))
      return LINK_ERROR_PATH;
    let route = decoded;
    if (!decoded.startsWith("/")) {
      const url = new URL(decoded);
      if (url.username || url.password || url.search || url.hash)
        return LINK_ERROR_PATH;
      if (url.protocol === "kkstudio-mobile:" && !url.port)
        route = `${url.hostname ? `/${url.hostname}` : ""}${url.pathname}`;
      else if (
        url.protocol === "https:" &&
        url.hostname === "kkai.plus" &&
        !url.port
      )
        route = url.pathname;
      else if (
        development &&
        (url.protocol === "exp:" || url.protocol === "exps:") &&
        ["localhost", "127.0.0.1", "10.0.2.2", "[::1]"].includes(
          url.hostname,
        ) &&
        url.port === "8081" &&
        url.pathname.startsWith("/--/")
      )
        route = url.pathname.slice(3);
      else return LINK_ERROR_PATH;
    }
    const groupPath = "/" + WORKSPACE_GROUP;
    if (route.startsWith(groupPath + "/"))
      route = route.slice(groupPath.length);
    route = route.replace(/\/$/, "") || "/";
    return allowedMobileLink(route, owned) ? route : LINK_ERROR_PATH;
  } catch {
    return LINK_ERROR_PATH;
  }
}
