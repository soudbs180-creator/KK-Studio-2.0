import { useEffect, useState } from "react";
import UiIcon from "../UiIcon";
import { filterAssets } from "../../domain/assets";
import "./assets.css";
import useAssetImport from "./useAssetImport";
import AssetPanelNavigation, {
  type AssetPanelTab,
} from "./AssetPanelNavigation";
import useAssetCollections from "./useAssetCollections";
import useAssetDetail from "./useAssetDetail";
import AssetActions from "./AssetActions";
import AssetPanelHeader from "./AssetPanelHeader";
import AssetPanelItems from "./AssetPanelItems";
import { AssetMultiActions } from "./AssetSelectionActions";
import useAssetSelection from "./useAssetSelection";
import AssetDetail from "./AssetDetail";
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
import type { AssetPanelProps } from "./AssetPanel.types.ts";
export type { AssetPanelProps } from "./AssetPanel.types.ts";

export default function AssetPanel({
  search,
  onSaveReview,
  docked,
  onExpand,
  onDock,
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
  const [tab, setTab] = useState<AssetPanelTab>(
    search?.detail?.type === "subject" ? "assets" : "canvas",
  );
  const [scope, setScope] = useState<AssetScope>(
    search ? "all" : docked ? "canvas" : "project",
  );
  const [section, setSection] = useState<AssetSection>("all");
  const [collapsed, setCollapsed] = useState(false);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [filter, setFilter] = useState({ ...EMPTY_FILTER, ...search?.filter });
  const { detail, detailLoading, detailError, openDetail, closeDetail } =
    useAssetDetail(search?.detail);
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
  const selection = useAssetSelection(
    items,
    detail?.id,
    docked,
    openDetail,
    closeDetail,
  );
  const visibleDetail =
    detail && (docked || selection.picked.some(({ id }) => id === detail.id))
      ? detail
      : null;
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
    selection.endMulti();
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
                    selection.reset();
                  },
                  onSection: (value) => {
                    setSection(value);
                    selection.reset();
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
          multi={selection.multi}
          onStartMulti={selection.startMulti}
        />
        {!docked && selection.multi && (
          <AssetMultiActions
            resultCount={items.length}
            selectedCount={selection.picked.length}
            onSelectAll={selection.selectAll}
            onClear={selection.deselectAll}
            onDone={selection.endMulti}
          />
        )}
        <AssetPanelItems
          detail={
            visibleDetail && (
              <AssetDetail
                reviewProject={project}
                saveReview={tab === "trash" ? undefined : onSaveReview}
                detail={visibleDetail}
                assets={source}
                loading={detailLoading}
                error={detailError}
                onBack={selection.back}
                onRetry={() => void openDetail(visibleDetail)}
                inCollection={collectionIds.has(visibleDetail.id)}
                onToggleCollection={() => toggleCollection(visibleDetail.id)}
                backIcon={<UiIcon name="undo" size={16} />}
              />
            )
          }
          items={items}
          selectedIds={selection.selectedIds}
          multi={!docked && selection.multi}
          view={docked ? "list" : view}
          docked={docked}
          trash={tab === "trash"}
          searchingArchive={searchingArchive}
          filtered={filtered}
          section={section}
          disabledReason={
            tab === "trash"
              ? (disabledReason ?? permanentDisabledReason)
              : undefined
          }
          loadPreview={archive?.loadPreview}
          onSelect={selection.select}
          onOpen={(asset) => void openDetail(asset)}
          onClearFilters={clearFilters}
          pagination={globalScope && tab === "canvas" ? archive : undefined}
        />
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
        onCreate={(subject) => {
          onAdd([subject], true);
          void openDetail(subject);
          setMessage("主体已创建 · 本次会话可用");
        }}
        input={input}
        onImportFiles={importFiles}
        message={message}
        archive={archive}
        selection={
          docked
            ? undefined
            : {
                selected: selection.picked,
                trash: tab === "trash",
                disabledReason,
                permanentDisabledReason,
                onRestore: handleRestore,
                onRemove: (asset, mode) =>
                  mode === "purge"
                    ? void handlePermanentDelete(asset.id)
                    : void handleSoftDelete(asset),
                onApplied: selection.reset,
              }
        }
        onDock={
          !docked && onDock
            ? () => {
                selection.endMulti();
                if (tab !== "canvas") switchTab("canvas");
                onDock();
              }
            : undefined
        }
      />
    </section>
  );
}
