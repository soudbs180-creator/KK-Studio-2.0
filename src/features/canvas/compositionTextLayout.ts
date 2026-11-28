import type { BoundComposition } from "../../domain/designComposition.ts";
import type { EditableTextLayer } from "../../domain/layeredSceneModel.ts";

export type TextLayoutRule = BoundComposition["textLayout"][number];

export function setLayerFont(
  ctx: CanvasRenderingContext2D,
  typography: EditableTextLayer["typography"],
  size: number,
) {
  const family =
    typography.fontFamily === "sans-serif"
      ? typography.fontFamily
      : JSON.stringify(typography.fontFamily);
  ctx.font = typography.fontWeight + " " + size + "px " + family;
  ctx.letterSpacing = typography.letterSpacing * size + "px";
}

export function fitCompositionText(
  ctx: CanvasRenderingContext2D,
  layer: EditableTextLayer,
  width: number,
  height: number,
  rule: TextLayoutRule,
) {
  const lines = layer.text.split("\n");
  const type = layer.typography;
  let size = type.fontSize;
  setLayerFont(ctx, type, size);
  const naturalWidth = Math.max(
    ...lines.map((line) => ctx.measureText(line).width),
  );
  const lineHeight = (fontSize: number) => fontSize * type.lineHeight;
  const maxLines = Math.min(lines.length, rule.maxLines);
  if (
    size + (maxLines - 1) * lineHeight(size) <= height &&
    naturalWidth <= width &&
    lines.length <= maxLines
  )
    return { lines, size };
  if (rule.overflow === "reject")
    throw new Error("设计文案超出图层允许的范围：" + layer.id);
  if (rule.overflow === "shrink") {
    if (lines.length > maxLines)
      throw new Error("设计文案超过可排版的行数：" + layer.id);
    size *= Math.min(
      width / Math.max(1, naturalWidth),
      height / (size + (lines.length - 1) * lineHeight(size)),
    );
    if (size < 1) throw new Error("设计文案无法在图层内排版：" + layer.id);
    setLayerFont(ctx, type, size);
    return { lines, size };
  }
  // Composition clips at the original size. Existing non-composition drawing
  // retains its previous behavior.
  return { lines: lines.slice(0, maxLines), size };
}
