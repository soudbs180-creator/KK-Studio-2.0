import type { CanvasConnection } from "./canvasGraph.ts";
import {
  canvasComparisonImage,
  IMAGE_COMPARE_NODE,
  maxReferenceCount,
  type CanvasCollectionItem,
} from "./canvasItems.ts";

export function nextComparisonInput(
  edges: CanvasConnection[],
  target: string,
  source: string,
  preferred?: CanvasConnection["compareInput"],
): CanvasConnection["compareInput"] {
  const incoming = edges.filter((edge) => edge.target === target);
  if (incoming.some((edge) => edge.source === source)) return undefined;
  return (preferred ? [preferred] : (["A", "B"] as const)).find(
    (input) => !incoming.some((edge) => edge.compareInput === input),
  );
}

export function allowsReferenceSource(
  target: CanvasCollectionItem,
  source: CanvasCollectionItem | undefined,
): boolean {
  if (target.kind === "file" || source?.kind === "file") return false;
  if (!source) return true;
  if (target.plugin?.type === IMAGE_COMPARE_NODE)
    return Boolean(canvasComparisonImage(source));
  if (target.kind === "image") return source.kind === "image";
  return (
    target.kind !== "video" || ["image", "video", "audio"].includes(source.kind)
  );
}

/** Reconcile live edits before either persistence or history observes the graph. */
export function reconcileCanvasConnections(
  items: CanvasCollectionItem[],
  edges: CanvasConnection[],
): CanvasConnection[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const next: CanvasConnection[] = [];
  for (const edge of edges) {
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    if (!source || !target || source.kind === "file" || target.kind === "file")
      continue;
    if (target.plugin?.type === IMAGE_COMPARE_NODE) {
      if (
        edge.kind !== "result" &&
        edge.source !== edge.target &&
        source.kind === "image" &&
        !source.plugin &&
        edge.compareInput &&
        nextComparisonInput(next, edge.target, edge.source, edge.compareInput)
      )
        next.push(edge);
      continue;
    }
    if (edge.compareInput) continue;
    if (edge.kind === "result") {
      next.push(edge);
      continue;
    }
    if (target.referenceOnly) continue;
    const limited = target.kind === "image" || target.kind === "video";
    if (!allowsReferenceSource(target, source)) continue;
    const incoming = next.filter(
      (candidate) =>
        candidate.target === edge.target && candidate.kind !== "result",
    ).length;
    if (!limited || incoming < maxReferenceCount(target)) next.push(edge);
  }
  return next.length === edges.length ? edges : next;
}
