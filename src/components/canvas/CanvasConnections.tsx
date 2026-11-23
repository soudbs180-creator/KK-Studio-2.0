import { useEffect, useMemo, useState } from "react";
import type { CanvasCollectionItem } from "../../domain/canvasItems";
import {
  connectionRenderBounds,
  type CanvasConnection,
} from "../../domain/canvasGraph";
import type {
  Point,
  ViewportRect,
  ViewTransform,
} from "../../domain/canvasViewport";
import { computeCanvasRenderVisibility } from "../../features/canvas/index.ts";
import CanvasConnectionItem from "./CanvasConnectionItem";

export default function CanvasConnections({
  edges,
  nodes,
  items,
  visible,
  onDelete,
  selectedNode,
  transform,
  viewport,
}: {
  edges: CanvasConnection[];
  nodes: Record<string, Point>;
  items: CanvasCollectionItem[];
  visible: boolean;
  onDelete: (id: string) => void;
  selectedNode?: string | null;
  transform?: ViewTransform;
  viewport?: ViewportRect;
}) {
  const [active, setActive] = useState<string | null>(null);
  const itemById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );
  const clip = Boolean(viewport && visible);
  const renderEntries = useMemo(
    () =>
      clip
        ? edges.map((edge) => ({
            id: edge.id,
            bounds: connectionRenderBounds(edge, nodes, itemById),
          }))
        : [],
    [clip, edges, nodes, itemById],
  );
  const visibleEdgeIds =
    transform && viewport && visible
      ? computeCanvasRenderVisibility({
          transform,
          viewport,
          nodes: [],
          edges: renderEntries,
          pinnedEdgeIds: active ? new Set([active]) : undefined,
        }).visibleEdgeIds
      : null;
  useEffect(() => {
    const dismiss = (event: PointerEvent): void => {
      if (
        event.target instanceof Element &&
        !event.target.closest(".connection")
      )
        setActive(null);
    };
    document.addEventListener("pointerdown", dismiss, true);
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, []);
  return (
    <div style={{ visibility: visible ? "visible" : "hidden" }}>
      {edges.map(
        (edge) =>
          (!visibleEdgeIds || visibleEdgeIds.has(edge.id)) && (
            <CanvasConnectionItem
              key={edge.id}
              edge={edge}
              source={itemById.get(edge.source)}
              target={itemById.get(edge.target)}
              sourcePoint={nodes[edge.source]}
              targetPoint={nodes[edge.target]}
              visible={visible}
              active={active === edge.id}
              related={Boolean(
                selectedNode &&
                (edge.source === selectedNode || edge.target === selectedNode),
              )}
              onActiveChange={setActive}
              onDelete={onDelete}
            />
          ),
      )}
    </div>
  );
}
