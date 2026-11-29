import type { CanvasCollectionItem } from "./canvasItems.ts";
export const CANVAS_IMAGE_DRAG = "application/x-kk-design-image";
export type DragMediaKind = "image" | "audio" | "video";
export type ImageDrag = {
  kind?: DragMediaKind;
  title: string;
  src?: string;
  assetId?: string;
  messageId?: string;
};
let current: { ticket: string; image: ImageDrag } | undefined;

// Only accept a drag issued by this renderer; external drops keep their native file path.
export function startImageDrag(transfer: DataTransfer, image: ImageDrag) {
  const ticket = crypto.randomUUID();
  current = { ticket, image };
  transfer.setData(CANVAS_IMAGE_DRAG, ticket);
  transfer.effectAllowed = "copy";
}
export function draggedImage(transfer: DataTransfer) {
  return current && transfer.getData(CANVAS_IMAGE_DRAG) === current.ticket
    ? current.image
    : undefined;
}
export function currentDragKind() {
  return current?.image.kind ?? "image";
}
export function endImageDrag() {
  current = undefined;
}

export function withDroppedImage(
  item: CanvasCollectionItem,
  assetId: string,
  title: string,
): CanvasCollectionItem {
  const next = {
    ...item,
    title: title || item.title,
    ...(item.kind === "image"
      ? { referenceSlot: item.referenceSlot ?? ("主体" as const) }
      : {}),
    assetId,
    preview: "kk-asset:" + assetId,
    updatedAt: Date.now(),
  };
  if (item.assetId && item.assetId !== assetId)
    next.parentAssetId = item.assetId;
  if (item.result) next.result = { ...item.result, src: next.preview, title };
  if (!item.result && (item.kind === "audio" || item.kind === "video"))
    next.result = {
      id: item.id,
      kind: item.kind,
      title,
      src: next.preview,
      description: "",
      source: "local",
    };
  return next;
}
