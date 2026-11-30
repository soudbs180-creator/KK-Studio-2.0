import type { Asset } from "../../domain/assets";

export interface AssetTrashActionsProps {
  asset: Asset;
  onRestore: (assetId: string) => void;
  onPermanentlyDelete: (assetId: string) => void;
  disabledReason?: string;
  permanentDisabledReason?: string;
}

type TrashOperation = (assetId: string) => void | Promise<void>;

export function useAssetTrash({
  trashedAssets = [],
  onRestoreAsset,
  onPermanentlyDeleteAsset,
  onDeleteAsset,
  setMessage,
}: {
  trashedAssets?: Asset[];
  onRestoreAsset?: TrashOperation;
  onPermanentlyDeleteAsset?: TrashOperation;
  onDeleteAsset?: TrashOperation;
  setMessage: (message: string) => void;
}) {
  const disabledReason =
    onDeleteAsset && onRestoreAsset
      ? undefined
      : "素材垃圾箱尚未接入持久存储，暂不可操作。";
  const permanentDisabledReason = onPermanentlyDeleteAsset
    ? undefined
    : "永久删除尚未完成引用检查，暂不可操作。";
  async function perform(
    assetId: string,
    operation: TrashOperation | undefined,
    success: string,
    blocked?: string,
  ): Promise<void> {
    if (blocked || !operation) {
      setMessage(blocked ?? "素材操作暂不可用。");
      return;
    }
    try {
      await operation(assetId);
      setMessage(success);
    } catch {
      setMessage("素材操作失败，未确认持久化，请重试。");
    }
  }
  return {
    activeTrash: trashedAssets,
    trashedIds: new Set(trashedAssets.map((asset) => asset.id)),
    disabledReason,
    permanentDisabledReason,
    handleSoftDelete: (asset: Asset) =>
      perform(asset.id, onDeleteAsset, "素材已移入垃圾箱", disabledReason),
    handleRestore: (assetId: string) =>
      perform(assetId, onRestoreAsset, "素材已还原", disabledReason),
    handlePermanentDelete: (assetId: string) =>
      perform(
        assetId,
        onPermanentlyDeleteAsset,
        "素材已彻底删除",
        permanentDisabledReason,
      ),
  };
}

export default function AssetTrashActions({
  asset,
  onRestore,
  onPermanentlyDelete,
  disabledReason,
  permanentDisabledReason,
}: AssetTrashActionsProps) {
  return (
    <div className="asset-trash-actions">
      <button
        type="button"
        className="kk-button kk-button--secondary asset-trash-btn"
        disabled={Boolean(disabledReason)}
        title={disabledReason}
        aria-description={disabledReason}
        data-kk-action="asset-restore"
        onClick={(e) => {
          e.stopPropagation();
          onRestore(asset.id);
        }}
      >
        还原
      </button>
      <button
        type="button"
        className="kk-button kk-button--danger asset-trash-btn"
        disabled={Boolean(permanentDisabledReason ?? disabledReason)}
        title={permanentDisabledReason ?? disabledReason}
        aria-description={permanentDisabledReason ?? disabledReason}
        data-kk-action="asset-purge"
        onClick={(e) => {
          e.stopPropagation();
          onPermanentlyDelete(asset.id);
        }}
      >
        彻底删除
      </button>
    </div>
  );
}

export function AssetSoftDeleteAction({
  asset,
  onDelete,
  disabledReason,
}: {
  asset: Asset;
  onDelete: (asset: Asset) => void;
  disabledReason?: string;
}) {
  return (
    <div className="asset-soft-delete-actions">
      <button
        type="button"
        className="kk-button kk-button--tertiary asset-soft-delete-btn"
        title={disabledReason ?? "移入垃圾箱"}
        disabled={Boolean(disabledReason)}
        aria-label={`移入垃圾箱 ${asset.name}`}
        aria-description={disabledReason}
        data-kk-action="asset-soft-delete"
        onClick={(e) => {
          e.stopPropagation();
          onDelete(asset);
        }}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 6h18" />
          <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
          <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
          <path d="M10 11v6" />
          <path d="M14 11v6" />
        </svg>
      </button>
    </div>
  );
}
