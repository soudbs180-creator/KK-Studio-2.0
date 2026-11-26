import type { CanvasCollectionItem } from "../../domain/canvasItems.ts";
import {
  rectangleMask,
  type MaskDocument,
} from "../../domain/imageEditMask.ts";
import type { ReviewComment } from "../../domain/reviewWorkflow.ts";
import { EDIT_COLORS } from "./palette.ts";

export function visualRepairForImage(
  source: CanvasCollectionItem,
  comments: readonly ReviewComment[] = [],
  mode = "redraw",
) {
  if (
    mode !== "redraw" ||
    source.kind !== "image" ||
    !source.assetId ||
    source.imageEditDraft?.regions.length ||
    source.imageEditPrompt?.trim()
  )
    return;
  const matching = comments.filter(
    (comment) =>
      comment.assetId === source.assetId &&
      comment.status === "open" &&
      comment.reviewTaskId?.startsWith("kvis-repair-") &&
      comment.region,
  );
  return matching.length === 1 ? matching[0] : undefined;
}

export function buildVisualRepairDraft(
  source: CanvasCollectionItem,
  finding: ReviewComment,
  width: number,
  height: number,
): MaskDocument | undefined {
  if (!visualRepairForImage(source, [finding]) || !finding.region) return;
  const { x, y, width: w, height: h } = finding.region;
  if (
    ![x, y, w, h].every(Number.isFinite) ||
    x < 0 ||
    y < 0 ||
    w <= 0 ||
    h <= 0 ||
    x + w > 1 ||
    y + h > 1
  )
    return;
  const runs = rectangleMask(
    width,
    height,
    { x: x * width, y: y * height },
    { x: (x + w) * width, y: (y + h) * height },
  );
  const color = EDIT_COLORS[0];
  return {
    width,
    height,
    regions: [
      {
        id: `review-${finding.id}`.slice(0, 120),
        runs,
        color: color.color,
        colorName: color.name,
        number: 1,
        instruction: finding.content,
      },
    ],
  };
}
