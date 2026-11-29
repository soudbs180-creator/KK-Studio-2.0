import { useEffect, useState } from "react";
import UiIcon from "../UiIcon";
import { filterAssets } from "../../domain/assets";
import "./assets.css";
import AssetEmpty from "./AssetEmpty";
import CreateSubject from "./CreateSubject";
import AssetCard from "./AssetCard";
import useAssetImport from "./useAssetImport";
import AssetDetail from "./AssetDetail";
import AssetPanelNavigation, {
  type AssetPanelTab,
} from "./AssetPanelNavigation";
import useAssetCollections from "./useAssetCollections";
import useAssetDetail from "./useAssetDetail";
import AssetActions from "./AssetActions";
import AssetPanelHeader from "./AssetPanelHeader";
import {
  EMPTY_FILTER,
  browseAssets,
  collectedAssets,
  hasAssetFilter,
  matchesAssetSource,
  type AssetScope,
  type AssetSection,
} from "./assetBrowser";
import AssetTrashActions, {
  AssetSoftDeleteAction,
  useAssetTrash,
} from "./AssetTrashActions";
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
      data-pencil-node={docked ? "CUSuY" : "GuAqj"}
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
          {detail ? (
            <AssetDetail
              backIcon={<UiIcon name="undo" size={16} />}
              detail={detail}
              assets={source}
              loading={detailLoading}
              error={detailError}
              onBack={() => closeDetail()}
              onRetry={() => void openDetail(detail)}
              inCollection={collectionIds.has(detail.id)}
              onToggleCollection={() => toggleCollection(detail.id)}
            />
          ) : items.length ? (
            items.map((asset) => (
              <div
                key={asset.id}
                className="asset-card-wrapper"
                style={{ display: "flex", flexDirection: "column" }}
              >
                <AssetCard
                  asset={asset}
                  selected={selected === asset.id}
                  onSelect={() => setSelected(asset.id)}
                  onOpen={() => void openDetail(asset)}
                  loadPreview={archive?.loadPreview}
                />
                {tab === "trash" ? (
                  <AssetTrashActions
                    asset={asset}
                    onRestore={handleRestore}
                    onPermanentlyDelete={handlePermanentDelete}
                    disabledReason={disabledReason}
                  />
                ) : (
                  !docked && (
                    <AssetSoftDeleteAction
                      asset={asset}
                      onDelete={handleSoftDelete}
                      disabledReason={disabledReason}
                    />
                  )
                )}
              </div>
            ))
          ) : (
            <AssetEmpty
              trash={tab === "trash"}
              searchingArchive={searchingArchive}
              filtered={filtered}
              section={section}
              disabledReason={disabledReason}
              clearFilters={clearFilters}
            />
          )}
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
