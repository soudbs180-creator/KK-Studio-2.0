import type { Asset } from "../../domain/assets";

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
