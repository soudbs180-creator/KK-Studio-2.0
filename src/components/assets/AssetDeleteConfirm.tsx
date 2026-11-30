import type { Asset } from "../../domain/assets";
import Modal from "../../shared/ui/Dialog";

export default function AssetDeleteConfirm({
  assets,
  mode,
  onCancel,
  onConfirm,
}: {
  assets: Asset[];
  mode: "trash" | "purge";
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const count = assets.length;
  const names = assets.map((asset) => asset.name).join("\n");
  const title =
    mode === "purge"
      ? `将 ${count} 项资产永久删除？`
      : `将 ${count} 项资产移入回收站？`;
  const description =
    mode === "purge"
      ? "永久删除后无法从回收站还原。取消将保留当前选择。"
      : "移入回收站后可恢复，不会直接永久删除。取消将保留当前选择。";
  const confirmLabel = mode === "purge" ? "确认永久删除" : "确认移入回收站";
  return (
    <Modal
      title={title}
      onClose={onCancel}
      closeOnBackdropClick={false}
      className="asset-delete-confirm"
    >
      <div className="asset-delete-confirm-body" data-pencil-node="ijHrh">
        <h2>{title}</h2>
        <p>{description}</p>
        <pre className="asset-delete-confirm-summary">{names}</pre>
        <div className="asset-delete-confirm-actions">
          <button
            type="button"
            className="kk-button kk-button--secondary"
            data-initial-focus
            data-kk-action="asset-delete-cancel"
            onClick={onCancel}
          >
            取消
          </button>
          <button
            type="button"
            className={
              mode === "purge"
                ? "kk-button kk-button--danger"
                : "kk-button kk-button--primary"
            }
            data-kk-action={
              mode === "purge" ? "asset-purge-confirm" : "asset-trash-confirm"
            }
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
