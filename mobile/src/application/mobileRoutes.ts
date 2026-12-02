import {
  ROUTE_ENTRIES,
  type Route,
  type RouteId,
} from "@kk-studio/creation-contracts/routes";

export const WORKSPACE_GROUP = "(workspace)";

const overrides: Partial<Record<RouteId, Pick<Route, "path" | "owns">>> = {
  workspace: { path: "/canvas/[id]", owns: "projects" },
  assets: { path: "/materials" },
  skills: { path: "/extensions" },
};

const directoryIndex = new Set<RouteId>([
  "assets",
  "comfy",
  "connections",
  "library",
  "library-item",
  "messages",
  "tasks",
]);

export const mobileRoutes = ROUTE_ENTRIES.flatMap(([routeId, route]) => {
  if (!route.mobile) return [];
  const { path, owns } = overrides[routeId] ?? route;
  const guard =
    route.requires === "public" || route.requires === "signedOut"
      ? route.requires
      : "workspace";
  return [
    {
      routeId,
      path,
      title: route.title,
      guard,
      owns,
      screen:
        (guard === "workspace" ? WORKSPACE_GROUP + "/" : "") +
        (path === "/" ? "index" : path.slice(1)) +
        (directoryIndex.has(routeId) ? "/index" : ""),
      load: "expo-file" as const,
      preloadId: path,
    },
  ];
});

const byId = new Map(mobileRoutes.map((route) => [route.routeId, route]));
export function getMobileRoute(routeId: RouteId) {
  const route = byId.get(routeId);
  if (!route) throw new Error("Unknown Expo route: " + routeId);
  return route;
}

/** With an ID, form a concrete href. Without one, Expo callers can pass params separately. */
export function mobilePath(routeId: RouteId, id?: string) {
  const { path } = getMobileRoute(routeId);
  return id === undefined ? path : path.replace("[id]", encodeURIComponent(id));
}

export const mobileRootScreens = [
  getMobileRoute("login"),
  { ...getMobileRoute("landing"), screen: WORKSPACE_GROUP },
  getMobileRoute("link-error"),
];
export const LINK_ERROR_PATH = getMobileRoute("link-error").path;

export function mobileRouteAllowed(
  guard: (typeof mobileRoutes)[number]["guard"],
  auth: string,
) {
  const workspaceAvailable = auth === "ready" || auth === "local";
  return (
    guard === "public" ||
    (guard === "workspace" ? workspaceAvailable : !workspaceAvailable)
  );
}

const publicAliases = [
  mobilePath("connection-detail", "new"),
  mobilePath("comfy-connection", "new"),
];
const staticPaths = new Set([
  ...mobileRoutes.filter(({ owns }) => !owns).map(({ path }) => path),
  ...publicAliases,
]);
const ownedPatterns = mobileRoutes.flatMap(({ path, owns }) => {
  if (!owns) return [];
  return [
    {
      owns,
      pattern: new RegExp(
        "^" + path.replace("[id]", "([A-Za-z0-9._:-]{1,200})") + "$",
      ),
    },
  ];
});

export function allowedMobileLink(
  path: string,
  ownership: Partial<Record<NonNullable<Route["owns"]>, ReadonlySet<string>>>,
): boolean {
  return (
    staticPaths.has(path) ||
    ownedPatterns.some(({ owns, pattern }) => {
      const id = pattern.exec(path)?.[1];
      return id !== undefined && ownership[owns]?.has(id);
    })
  );
}
