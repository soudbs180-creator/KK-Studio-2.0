import { useEffect, useState } from "react";
import UiIcon from "../UiIcon";
import { filterAssets } from "../../domain/assets";
import "./assets.css";
import CreateSubject from "./CreateSubject";
import useAssetImport from "./useAssetImport";
import AssetPanelNavigation, {
  type AssetPanelTab,
} from "./AssetPanelNavigation";
import useAssetCollections from "./useAssetCollections";
import useAssetDetail from "./useAssetDetail";
import AssetActions from "./AssetActions";
import AssetPanelHeader from "./AssetPanelHeader";
import AssetPanelItems from "./AssetPanelItems";
import {
  EMPTY_FILTER,
  browseAssets,
  collectedAssets,
  hasAssetFilter,
  matchesAssetSource,
  type AssetScope,
  type AssetSection,
} from "./assetBrowser";
import { useAssetTrash } from "./AssetTrashActions";
import type { Asset } from "../../domain/assets";
import type { AssetPanelProps } from "./AssetPanel.types.ts";
export type { AssetPanelProps } from "./AssetPanel.types.ts";

export default function AssetPanel({
  search,
  docked,
  onExpand,
  project,
  projects = [],
  libraryAssets = [],
  onOpenStoryboard,
  onClose,
  assets,
  archiveAssets = [],
  subjects,
  projectScoped = false,
  trashedAssets = [],
  onAdd,
  onRestoreAsset,
  onPermanentlyDeleteAsset,
  onDeleteAsset,
  archive,
}: AssetPanelProps) {
  const [tab, setTab] = useState<AssetPanelTab>("canvas");
  const [pendingDelete, setPendingDelete] = useState<{
    assets: Asset[];
    mode: "trash" | "purge";
  } | null>(null);
  const [scope, setScope] = useState<AssetScope>(
    search ? "all" : docked ? "canvas" : "project",
  );
  const [section, setSection] = useState<AssetSection>("all");
  const [collapsed, setCollapsed] = useState(false);
  const [view, setView] = useState<"grid" | "list">("list");
  const [filter, setFilter] = useState({ ...EMPTY_FILTER, ...search?.filter });
  const [selected, setSelected] = useState(assets[0]?.id ?? "");
  const { detail, detailLoading, detailError, openDetail, closeDetail } =
    useAssetDetail(search?.detail);
  const [creating, setCreating] = useState(false);
  const [sourceFilter, setSourceFilter] = useState("all");

  const { message, setMessage, busy, input, importFiles } = useAssetImport(
    (additions) => {
      onAdd(additions, tab === "assets");
      clearFilters();
    },
  );
  const { collectionIds, toggleCollection } = useAssetCollections(setMessage);
  const {
    activeTrash,
    trashedIds,
    handleSoftDelete,
    handleRestore,
    handlePermanentDelete,
    disabledReason,
    permanentDisabledReason,
  } = useAssetTrash({
    trashedAssets,
    onRestoreAsset,
    onPermanentlyDeleteAsset,
    onDeleteAsset,
    setMessage,
  });

  const browserAssets =
    project && tab === "canvas"
      ? browseAssets(
          scope,
          section,
          project,
          projects,
          assets,
          libraryAssets,
          collectionIds,
        )
      : assets;
  const localCollection = tab === "canvas" && sourceFilter === "collection";
  const canvasAssets = localCollection
    ? collectedAssets(archiveAssets, assets, collectionIds)
    : browserAssets;
  const source =
    tab === "canvas"
      ? canvasAssets.filter((a) => !trashedIds.has(a.id))
      : tab === "assets"
        ? subjects.filter((a) => !trashedIds.has(a.id))
        : activeTrash;
  const items = filterAssets(source, filter).filter((asset) =>
    matchesAssetSource(asset, sourceFilter, collectionIds),
  );
  const resourcePacks = Array.from(
    new Set(source.map((asset) => asset.resourcePackId).filter(Boolean)),
  ) as string[];
  const filtered = hasAssetFilter(filter, sourceFilter);
  const globalScope = !projectScoped || scope === "all";
  const searchingArchive =
    (localCollection
      ? canvasAssets.length < collectionIds.size
      : globalScope) &&
    tab === "canvas" &&
    (filtered || section !== "all") &&
    Boolean(archive?.hasMore);

  useEffect(() => {
    if (searchingArchive && !archive?.loading && !archive?.error)
      archive?.loadMore();
  }, [searchingArchive, archive?.loading, archive?.error, archive?.loadMore]);

  function clearFilters(): void {
    setFilter(EMPTY_FILTER);
    setSourceFilter("all");
  }

  function switchTab(value: AssetPanelTab): void {
    setTab(value);
    clearFilters();
    closeDetail(false);
    const first = { canvas: assets, assets: subjects, trash: activeTrash }[
      value
    ][0];
    setSelected(first?.id ?? "");
    setMessage("");
  }

  return (
    <section
      className="asset-panel"
      data-testid="asset-panel"
      data-pencil-node={docked ? "CUSuY" : "j7FfuS"}
      data-collapsed={docked && collapsed}
    >
      <AssetPanelHeader
        browser={docked ? { section, scope } : undefined}
        collapsed={collapsed}
        onToggle={docked ? () => setCollapsed(!collapsed) : undefined}
        onOpenStoryboard={docked ? undefined : onOpenStoryboard}
        onClose={onClose}
      />
      <div className="asset-panel-body">
        <AssetPanelNavigation
          docked={docked}
          browser={
            project
              ? {
                  scope,
                  section,
                  onScope: (value) => {
                    setScope(value);
                    closeDetail(false);
                  },
                  onSection: (value) => {
                    setSection(value);
                    closeDetail(false);
                  },
                }
              : undefined
          }
          tab={tab}
          view={view}
          filter={filter}
          sourceFilter={sourceFilter}
          source={source}
          resultCount={items.length}
          resourcePacks={resourcePacks}
          onTab={switchTab}
          onView={setView}
          onFilter={(patch) => setFilter({ ...filter, ...patch })}
          onSource={setSourceFilter}
        />
        <div className={`asset-content ${docked ? "list" : view}`}>
          <AssetPanelItems
            detail={detail}
            detailLoading={detailLoading}
            detailError={detailError}
            backIcon={<UiIcon name="undo" size={16} />}
            items={items}
            source={source}
            selected={selected}
            view={view}
            docked={docked}
            tab={tab}
            trash={tab === "trash"}
            searchingArchive={searchingArchive}
            filtered={filtered}
            section={section}
            disabledReason={disabledReason}
            permanentDisabledReason={permanentDisabledReason}
            pendingDelete={pendingDelete}
            collectionIds={collectionIds}
            loadPreview={archive?.loadPreview}
            onSelect={setSelected}
            onOpen={(asset) => void openDetail(asset)}
            onBack={() => closeDetail()}
            onRetry={() => detail && void openDetail(detail)}
            onToggleCollection={toggleCollection}
            onRestore={handleRestore}
            onRequestPurge={(asset) => {
              if (permanentDisabledReason) {
                void handlePermanentDelete(asset.id);
                return;
              }
              setPendingDelete({ assets: [asset], mode: "purge" });
            }}
            onRequestSoftDelete={(target) => {
              if (disabledReason) {
                void handleSoftDelete(target);
                return;
              }
              setPendingDelete({ assets: [target], mode: "trash" });
            }}
            onClearFilters={clearFilters}
            onCancelDelete={() => setPendingDelete(null)}
            onConfirmDelete={() => {
              const request = pendingDelete;
              setPendingDelete(null);
              if (!request) return;
              for (const asset of request.assets) {
                if (request.mode === "purge")
                  void handlePermanentDelete(asset.id);
                else void handleSoftDelete(asset);
              }
            }}
          />
        </div>
        {!detail && globalScope && tab === "canvas" && archive?.hasMore && (
          <button
            className="kk-button kk-button--secondary asset-load-more"
            type="button"
            disabled={archive.loading}
            onClick={archive.loadMore}
          >
            {archive.loading ? "正在读取…" : "加载更多素材"}
          </button>
        )}
      </div>
      {docked && (
        <button
          className="kk-button kk-button--secondary asset-expand"
          onClick={onExpand}
        >
          <UiIcon name="archive" size={16} /> 打开完整资产管理
        </button>
      )}
      <AssetActions
        showImport={!docked && tab !== "trash"}
        showSubjectActions={tab === "assets"}
        busy={busy}
        onCreate={() => {
          setCreating(true);
          setMessage("");
        }}
        input={input}
        onImportFiles={importFiles}
        message={message}
        archive={archive}
      />
      {creating && (
        <CreateSubject
          onClose={() => setCreating(false)}
          onCreate={(subject) => {
            onAdd([subject], true);
            setCreating(false);
            setSelected(subject.id);
            setMessage("主体已创建 · 本次会话可用");
          }}
        />
      )}
    </section>
  );
}
