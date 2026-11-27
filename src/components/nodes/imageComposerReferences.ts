import type {
  CanvasCollectionItem,
  CanvasReference,
} from "../../domain/canvasItems";

export function imageComposerReferences(
  item: CanvasCollectionItem,
  image: string | undefined,
  references?: CanvasReference[],
): CanvasReference[] {
  const incomingReferences = references ?? [];
  return;
  item.referenceSlot === "主体" && item.assetId
    ? [
        {
          assetId: item.assetId,
          title: item.title,
          preview: image || item.preview,
          slot: "主体",
        },
        ...incomingReferences.filter(
          (reference) => reference.assetId !== item.assetId,
        ),
      ]
    : incomingReferences;
}
