import { lazy } from "react";
import type { ShellLoadId } from "../../packages/creation-contracts/routeRegistry.ts";

const loaders = {
  prompts: () => import("../components/PromptLibraryPanel"),
  assets: () => import("../components/assets/AssetPanel"),
  settings: () => import("../components/settings/SettingsPanel"),
  projects: () => import("../components/LibraryPage"),
  search: () => import("../components/CatalogPanel"),
  skills: () => import("../components/SkillsPage"),
  shortcuts: () => import("../components/ShortcutsPanel"),
  help: () => import("../components/InfoPanel"),
  tasks: () => import("../components/TaskWorkbench"),
} satisfies Record<ShellLoadId, () => Promise<unknown>>;

export const shellPreloadIds = Object.keys(loaders);
export const preloadShellRoute = (id: ShellLoadId) => loaders[id]();
export const shellPanels = {
  prompts: lazy(loaders.prompts),
  assets: lazy(loaders.assets),
  settings: lazy(loaders.settings),
  projects: lazy(loaders.projects),
  search: lazy(loaders.search),
  skills: lazy(loaders.skills),
  shortcuts: lazy(loaders.shortcuts),
  help: lazy(loaders.help),
  tasks: lazy(loaders.tasks),
} satisfies Record<ShellLoadId, unknown>;
