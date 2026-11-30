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
}: {
  item: CanvasCollectionItem;
  children?: ReactNode;
}) {
  return (
    <header className="canvas-card-header">
      <span className="canvas-card-title">
        <UiIcon name={item.kind} size={16} />
        <span title={item.title}>{item.title}</span>
      </span>
      <span className="canvas-card-meta">
        {children ?? CANVAS_KIND_LABELS[item.kind]}
      </span>
    </header>
  );
}
