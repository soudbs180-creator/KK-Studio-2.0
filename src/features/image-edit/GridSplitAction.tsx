import { useRef, useState } from "react";
import type { CanvasCollectionItem } from "../../domain/canvasItems.ts";
import { GridSplitDialog } from "./GridSplitDialog.tsx";

export function GridSplitAction({
  source,
  className,
  disabled,
}: {
  source: CanvasCollectionItem;
  className: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={className}
        disabled={disabled || !source.assetId}
        title={!source.assetId ? "请先导入归档原件" : undefined}
        onClick={() => setOpen(true)}
      >
        宫格切片
      </button>
      {open && (
        <GridSplitDialog
          key={source.assetId}
          source={source}
          onClose={() => {
            setOpen(false);
            trigger.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </>
  );
}
