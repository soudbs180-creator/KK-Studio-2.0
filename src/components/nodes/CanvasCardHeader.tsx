import type { ReactNode } from "react";
import {
  CANVAS_KIND_LABELS,
  type CanvasCollectionItem,
} from "../../domain/canvasItems";
import UiIcon from "../UiIcon";

/** Pen 03: one title row for every source, result and empty media card. */
export default function CanvasCardHeader({
  item,
  children,
  showMeta = true,
  pencilNode,
}: {
  item: CanvasCollectionItem;
  children?: ReactNode;
  showMeta?: boolean;
  pencilNode?: string;
}) {
  return (
    <header className="canvas-card-header" data-pencil-node={pencilNode}>
      <span className="canvas-card-title">
        <UiIcon
          name={item.kind === "file" ? "file-text" : item.kind}
          size={16}
        />
        <span title={item.title}>{item.title}</span>
      </span>
      {showMeta && (
        <span className="canvas-card-meta">
          {children ?? CANVAS_KIND_LABELS[item.kind]}
        </span>
      )}
    </header>
  );
}
