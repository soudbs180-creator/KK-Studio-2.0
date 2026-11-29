import {
  ROUTE_ENTRIES,
  type RouteId,
} from "../../packages/creation-contracts/routeRegistry.ts";

/** Desktop and Web run the same state-based router. These are its legacy aliases. */
const aliases = new Map([
  ["favorites", "tags"],
  ["comfyui", "settings/comfy"],
  ["local-models", "settings/comfy"],
]);
export const shellRoutes = Object.fromEntries(
  ROUTE_ENTRIES.flatMap(([id, route]) =>
    route.shell ? [[id, { ...route, routeId: id, preloadId: route.load }]] : [],
  ),
);

export function resolveShellRoute(view: string) {
  const path = aliases.get(view) ?? view;
  const [requested, detail] = path.replace(/^\//, "").split("/");
  const routePath = "/" + requested;
  const route = Object.hasOwn(shellRoutes, requested)
    ? shellRoutes[requested as RouteId]
    : (Object.values(shellRoutes).find(({ path }) => path === routePath) ??
      shellRoutes.help);
  return { route, detail };
}
