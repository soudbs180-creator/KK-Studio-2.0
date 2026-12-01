import { useState } from "react";
import type { Asset } from "../../domain/assets";

export default function useAssetSelection(
  items: Asset[],
  detailId: string | undefined,
  docked: boolean | undefined,
  openDetail: (asset: Asset) => Promise<void>,
  closeDetail: (restoreFocus?: boolean) => void,
) {
  const [selected, setSelected] = useState("");
  const [checked, setChecked] = useState<Set<string> | null>(null);
  const selectedIds = checked ?? new Set([detailId ?? selected]);
  const picked = items.filter(({ id }) => selectedIds.has(id));

  function select(asset: Asset): void {
    if (!checked) {
      if (docked) setSelected(asset.id);
      else if (detailId !== asset.id) void openDetail(asset);
      return;
    }
    const next = new Set(checked);
    if (next.has(asset.id)) next.delete(asset.id);
    else next.add(asset.id);
    setChecked(next);
  }

  function reset(): void {
    closeDetail(false);
    setSelected("");
    if (checked) setChecked(new Set());
  }

  return {
    selectedIds,
    picked,
    select,
    reset,
    multi: checked !== null,
    startMulti() {
      reset();
      setChecked(new Set());
    },
    endMulti() {
      reset();
      setChecked(null);
    },
    selectAll() {
      setChecked(new Set(items.map(({ id }) => id)));
    },
    deselectAll() {
      setChecked(new Set());
    },
    back() {
      setSelected("");
      closeDetail();
    },
  };
}
