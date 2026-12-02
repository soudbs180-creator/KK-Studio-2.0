import {
  cardVisualBounds,
  connectionGeometry,
  connectionRenderBounds,
} from "../../domain/canvasGraph.ts";
import { enclosingRect } from "../../domain/canvasViewport.ts";
import type { CanvasOperationState } from "../../domain/canvasOperations.ts";
import { loadStoredAsset } from "../creation/index.ts";
import { renderLayeredArtboard } from "./renderLayeredArtboard.ts";
import { decodeImage } from "../image-edit/index.ts";

/** Export the model's card contents, positions and edges without executing HTML. */
export async function exportCanvasImage(
  state: CanvasOperationState,
): Promise<string> {
  const items = new Map(state.items.map((item) => [item.id, item]));
  const rects = state.items.flatMap((item) => {
    const p = state.canvas.positions[item.id];
    if (!p) return [];
    const body = cardVisualBounds(item);
    return [{ ...body, x: p.x + body.x, y: p.y + body.y }];
  });
  for (const edge of state.canvas.edges) {
    const curve = connectionRenderBounds(edge, state.canvas.positions, items);
    if (curve) rects.push(curve);
  }
  const bounds = enclosingRect(rects);
  if (!bounds) throw new Error("画布为空，无法导出图片");
  const scale = Math.min(
    1,
    4096 / Math.max(bounds.width + 64, bounds.height + 64),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil((bounds.width + 64) * scale);
  canvas.height = Math.ceil((bounds.height + 64) * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("当前环境无法导出画布");
  const surface = getComputedStyle(document.documentElement);
  ctx.fillStyle =
    surface.getPropertyValue("--canvas-bg").trim() || surface.backgroundColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.translate(32 - bounds.x, 32 - bounds.y);
  ctx.strokeStyle =
    surface.getPropertyValue("--kk-border-default").trim() || surface.color;
  ctx.lineWidth = 2;
  for (const edge of state.canvas.edges) {
    const curve = connectionGeometry(edge, state.canvas.positions, items);
    if (curve) ctx.stroke(new Path2D(curve.path));
  }
  ctx.lineWidth = 1;
  for (const item of state.items) {
    const origin = state.canvas.positions[item.id];
    if (!origin) continue;
    const body = cardVisualBounds(item);
    const p = { x: origin.x + body.x, y: origin.y + body.y };
    ctx.fillStyle =
      surface.getPropertyValue("--canvas-bg").trim() || surface.backgroundColor;
    ctx.fillRect(p.x, p.y, body.width, body.height);
    ctx.strokeRect(p.x, p.y, body.width, body.height);
    ctx.fillStyle =
      surface.getPropertyValue("--text-primary").trim() || surface.color;
    ctx.font = "20px sans-serif";
    ctx.fillText(item.title, p.x + 16, p.y + 32, body.width - 32);
    if (
      item.kind === "image" &&
      (item.assetId || item.preview || item.result?.src)
    ) {
      const artboard =
        item.layeredImage?.sourceAssetId === item.assetId
          ? item.layeredImage?.artboard
          : undefined;
      const source = artboard
        ? undefined
        : item.assetId
          ? (await loadStoredAsset(item.assetId))?.preview
          : (item.preview ?? item.result?.src);
      if (!source && !artboard)
        throw new Error(`图片原件无法恢复：${item.title}`);
      const image = artboard
        ? await renderLayeredArtboard(artboard)
        : await decodeImage(source!);
      const scale = Math.min(
        (body.width - 32) / image.width,
        (body.height - 64) / image.height,
      );
      ctx.drawImage(
        image,
        p.x + 16,
        p.y + 48,
        image.width * scale,
        image.height * scale,
      );
      continue;
    }
    ctx.font = "14px sans-serif";
    const lines = (item.result?.text ?? item.prompt ?? item.description).split(
      "\n",
    );
    lines
      .slice(0, Math.floor((body.height - 56) / 22))
      .forEach((line, i) =>
        ctx.fillText(line, p.x + 16, p.y + 64 + i * 22, body.width - 32),
      );
  }
  return canvas.toDataURL("image/png");
}
