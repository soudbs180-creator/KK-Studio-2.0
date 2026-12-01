import type { ReactNode } from "react";
import type { Asset } from "../../domain/assets";
import type { AssetArchiveState } from "../../features/creation/index.ts";
import AssetCard from "./AssetCard";
import AssetEmpty from "./AssetEmpty";

export default function AssetPanelItems({
  detail,
  items,
  selectedIds,
  multi,
  view,
  docked,
  trash,
  searchingArchive,
  filtered,
  section,
  disabledReason,
  loadPreview,
  onSelect,
  onOpen,
  onClearFilters,
  pagination,
}: {
  detail?: ReactNode;
  items: Asset[];
  selectedIds: ReadonlySet<string>;
  multi: boolean;
  view: "grid" | "list";
  docked?: boolean;
  trash: boolean;
  searchingArchive: boolean;
  filtered: boolean;
  section: string;
  disabledReason?: string;
  loadPreview?: AssetArchiveState["loadPreview"];
  onSelect: (asset: Asset) => void;
  onOpen: (asset: Asset) => void;
  onClearFilters: () => void;
  pagination?: AssetArchiveState;
}) {
  return (
    <div
      className="asset-result-space"
      data-pencil-node={docked ? undefined : "DN9U5"}
    >
      {!(detail && docked) && (
        <div className="asset-result-list">
          <div className={`asset-content ${view}`}>
            {items.length ? (
              items.map((asset) => (
                <div key={asset.id} className="asset-card-wrapper">
                  <AssetCard
                    asset={asset}
                    selected={selectedIds.has(asset.id)}
                    multi={multi}
                    docked={docked}
                    view={view}
                    onSelect={() => onSelect(asset)}
                    onOpen={() => onOpen(asset)}
                    loadPreview={loadPreview}
                  />
                </div>
              ))
            ) : (
              <AssetEmpty
                trash={trash}
                searchingArchive={searchingArchive}
                filtered={filtered}
                section={section}
                disabledReason={disabledReason}
                clearFilters={onClearFilters}
              />
            )}
          </div>
          {pagination?.hasMore && (
            <button
              className="kk-button kk-button--secondary asset-load-more"
              type="button"
              disabled={pagination.loading}
              onClick={pagination.loadMore}
            >
              {pagination.loading ? "正在读取…" : "加载更多素材"}
            </button>
          )}
        </div>
      )}
      {detail}
    </div>
  );
}
