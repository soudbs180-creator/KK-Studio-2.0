import type { Asset } from "../../domain/assets";
import type { AssetArchiveState } from "../../features/creation/index.ts";
import AssetCard from "./AssetCard";
import AssetEmpty from "./AssetEmpty";
import AssetTrashActions, { AssetSoftDeleteAction } from "./AssetTrashActions";
import AssetDeleteConfirm from "./AssetDeleteConfirm";
import AssetDetail from "./AssetDetail";
import type { ReactNode } from "react";

export default function AssetPanelItems({
  detail,
  detailLoading,
  detailError,
  backIcon,
  items,
  source,
  selected,
  view,
  docked,
  tab,
  trash,
  searchingArchive,
  filtered,
  section,
  disabledReason,
  permanentDisabledReason,
  pendingDelete,
  collectionIds,
  loadPreview,
  onSelect,
  onOpen,
  onBack,
  onRetry,
  onToggleCollection,
  onRestore,
  onRequestPurge,
  onRequestSoftDelete,
  onClearFilters,
  onCancelDelete,
  onConfirmDelete,
}: {
  detail?: Asset | null;
  detailLoading: boolean;
  detailError: string;
  backIcon: ReactNode;
  items: Asset[];
  source: Asset[];
  selected: string;
  view: "grid" | "list";
  docked?: boolean;
  tab: string;
  trash: boolean;
  searchingArchive: boolean;
  filtered: boolean;
  section: string;
  disabledReason?: string;
  permanentDisabledReason?: string;
  pendingDelete: { assets: Asset[]; mode: "trash" | "purge" } | null;
  collectionIds: Set<string>;
  loadPreview?: AssetArchiveState["loadPreview"];
  onSelect: (id: string) => void;
  onOpen: (asset: Asset) => void;
  onBack: () => void;
  onRetry: () => void;
  onToggleCollection: (id: string) => void;
  onRestore: (id: string) => void;
  onRequestPurge: (asset: Asset) => void;
  onRequestSoftDelete: (asset: Asset) => void;
  onClearFilters: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  return (
    <>
      {detail ? (
        <AssetDetail
          backIcon={backIcon}
          detail={detail}
          assets={source}
          loading={detailLoading}
          error={detailError}
          onBack={onBack}
          onRetry={onRetry}
          inCollection={collectionIds.has(detail.id)}
          onToggleCollection={() => onToggleCollection(detail.id)}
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
              view={docked ? "list" : view}
              onSelect={() => onSelect(asset.id)}
              onOpen={() => onOpen(asset)}
              loadPreview={loadPreview}
            />
            {tab === "trash" ? (
              <AssetTrashActions
                asset={asset}
                onRestore={onRestore}
                onPermanentlyDelete={() => onRequestPurge(asset)}
                disabledReason={disabledReason}
                permanentDisabledReason={permanentDisabledReason}
              />
            ) : (
              !docked && (
                <AssetSoftDeleteAction
                  asset={asset}
                  onDelete={onRequestSoftDelete}
                  disabledReason={disabledReason}
                />
              )
            )}
          </div>
        ))
      ) : (
        <AssetEmpty
          trash={trash}
          searchingArchive={searchingArchive}
          filtered={filtered}
          section={section}
          disabledReason={
            trash ? (disabledReason ?? permanentDisabledReason) : disabledReason
          }
          clearFilters={onClearFilters}
        />
      )}
      {pendingDelete ? (
        <AssetDeleteConfirm
          assets={pendingDelete.assets}
          mode={pendingDelete.mode}
          onCancel={onCancelDelete}
          onConfirm={onConfirmDelete}
        />
      ) : null}
    </>
  );
}
