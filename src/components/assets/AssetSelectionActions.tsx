import type { Asset } from "../../domain/assets";
import { useState } from "react";
import UiIcon from "../UiIcon";
import AssetDeleteConfirm from "./AssetDeleteConfirm";

export function AssetMultiActions({
  resultCount,
  selectedCount,
  onSelectAll,
  onClear,
  onDone,
}: {
  resultCount: number;
  selectedCount: number;
  onSelectAll: () => void;
  onClear: () => void;
  onDone: () => void;
}) {
  return (
    <div
      className="asset-multi-bar"
      data-pencil-node="iqFMt"
      role="group"
      aria-label="多选操作"
    >
      <button
        type="button"
        className="kk-button kk-button--secondary"
        data-kk-action="asset-select-all"
        onClick={onSelectAll}
        disabled={!resultCount}
      >
        全选
      </button>
      <button
        type="button"
        className="kk-button kk-button--tertiary"
        data-kk-action="asset-deselect-all"
        onClick={onClear}
        disabled={!selectedCount}
      >
        取消全选
      </button>
      <button
        type="button"
        className="kk-button kk-button--tertiary"
        data-kk-action="asset-end-multi"
        onClick={onDone}
      >
        完成
      </button>
    </div>
  );
}

export default function AssetSelectionActions({
  selected,
  trash,
  disabledReason,
  permanentDisabledReason,
  onRestore,
  onRemove,
  onApplied,
}: {
  selected: Asset[];
  trash: boolean;
  disabledReason?: string;
  permanentDisabledReason?: string;
  onRestore: (id: string) => void;
  onRemove: (asset: Asset, mode: "trash" | "purge") => void;
  onApplied: () => void;
}) {
  const [pending, setPending] = useState<{
    assets: Asset[];
    mode: "trash" | "purge";
  } | null>(null);
  const label =
    selected.length === 1 ? `移入垃圾箱 ${selected[0].name}` : "移入回收站";
  return (
    <>
      {trash ? (
        <>
          <button
            type="button"
            className="kk-button kk-button--secondary"
            disabled={!selected.length || Boolean(disabledReason)}
            aria-description={disabledReason}
            data-kk-action="asset-restore"
            onClick={() => {
              for (const asset of selected) onRestore(asset.id);
              onApplied();
            }}
          >
            还原所选
          </button>
          <button
            type="button"
            className="kk-button kk-button--danger"
            disabled={
              !selected.length ||
              Boolean(permanentDisabledReason ?? disabledReason)
            }
            title={permanentDisabledReason ?? disabledReason}
            aria-description={permanentDisabledReason ?? disabledReason}
            data-kk-action="asset-purge"
            onClick={() => setPending({ assets: selected, mode: "purge" })}
          >
            永久删除
          </button>
        </>
      ) : (
        <button
          type="button"
          className="kk-button kk-button--tertiary asset-trash-selection"
          disabled={!selected.length || Boolean(disabledReason)}
          aria-label={label}
          aria-description={disabledReason}
          data-kk-action="asset-soft-delete"
          onClick={() => setPending({ assets: selected, mode: "trash" })}
        >
          <UiIcon name="delete" size={16} /> 移入回收站
        </button>
      )}
      {pending && (
        <AssetDeleteConfirm
          {...pending}
          onCancel={() => setPending(null)}
          onConfirm={() => {
            for (const asset of pending.assets) onRemove(asset, pending.mode);
            setPending(null);
            onApplied();
          }}
        />
      )}
    </>
  );
}
