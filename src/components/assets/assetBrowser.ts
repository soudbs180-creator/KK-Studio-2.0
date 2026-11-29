import {
  getAssetTags,
  workspaceAssets,
  type Asset,
  type AssetFilter,
} from "../../domain/assets";
import type { CreationProject } from "../../domain/creationTypes";

export const EMPTY_FILTER: AssetFilter = {
  query: "",
  type: "all",
  tag: "all",
  days: 0,
  resourcePackId: "all",
  sort: "newest",
};
export const scopes = {
  canvas: "当前画布",
  project: "当前项目",
  all: "全部资产",
};
export const sections = {
  all: "全部",
  liked: "喜欢",
  saved: "收藏",
  tagged: "标签",
};
export type AssetScope = keyof typeof scopes;
export type AssetSection = keyof typeof sections;

export function browseAssets(
  scope: AssetScope,
  section: AssetSection,
  active: CreationProject,
  projects: CreationProject[],
  projectAssets: Asset[],
  library: Asset[],
  collections: Set<string>,
) {
  const pages = projects.filter(
    (page) =>
      page.trashedAt === undefined &&
      (page.id === active.id ||
        scope === "all" ||
        (scope === "project" &&
          active.importedWorkspaceId &&
          page.importedWorkspaceId === active.importedWorkspaceId)),
  );
  const canvasAssets = workspaceAssets(
    { ...active, projectAssetRefs: [] },
    [],
    library,
  );
  const rows =
    scope === "canvas"
      ? canvasAssets
      : scope === "project"
        ? projectAssets
        : [
            ...library,
            ...pages.flatMap((page) => workspaceAssets(page, [], library)),
            ...projectAssets,
          ];
  const byId = new Map(rows.map((asset) => [asset.id, asset]));
  const matched = new Set<string>(section === "saved" ? collections : []);
  for (const page of pages) {
    const selected = new Set(
      section === "liked" ? page.likedIds : page.favoriteIds,
    );
    for (const item of page.items) {
      const id = item.assetId ?? item.id;
      const asset = byId.get(id);
      if (!asset) continue;
      if (item.tags?.length)
        byId.set(id, {
          ...asset,
          tags: [...new Set([...getAssetTags(asset), ...item.tags])],
        });
      if (selected.has(item.id)) matched.add(id);
    }
  }
  return [...byId.values()].filter(
    (asset) =>
      section === "all" ||
      (section === "tagged"
        ? getAssetTags(asset).length > 0
        : matched.has(asset.id)),
  );
}

export function collectedAssets(
  archive: Asset[],
  canvas: Asset[],
  ids: ReadonlySet<string>,
): Asset[] {
  const saved = new Map<string, Asset>();
  for (const asset of [...archive, ...canvas]) {
    if (ids.has(asset.id)) saved.set(asset.id, asset);
  }
  return [...saved.values()];
}

export function hasAssetFilter(filter: AssetFilter, sourceFilter: string) {
  return Boolean(
    filter.query.trim() ||
    filter.type !== "all" ||
    filter.tag !== "all" ||
    filter.days ||
    filter.resourcePackId !== "all" ||
    sourceFilter !== "all",
  );
}

export function matchesAssetSource(
  asset: Asset,
  source: string,
  collections: ReadonlySet<string>,
): boolean {
  switch (source) {
    case "all":
      return true;
    case "collection":
      return collections.has(asset.id);
    case "provider":
    case "upload":
      return asset.source === source;
    default:
      return !asset.src && !asset.sha256;
  }
}
