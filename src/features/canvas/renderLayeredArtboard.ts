import { decodeImage } from "../image-edit/index.ts";
import { loadStoredAsset } from "../creation/index.ts";
import type {
  LayeredArtboard,
  LayeredSceneLayer,
} from "./layeredSceneGraph.ts";

type Vector = Extract<LayeredSceneLayer, { kind: "Vector" }>;
type Text = Extract<LayeredSceneLayer, { kind: "EditableText" }>;

function rect(
  frame: LayeredSceneLayer["frame"],
  width: number,
  height: number,
) {
  return [
    frame.x * width,
    frame.y * height,
    frame.width * width,
    frame.height * height,
  ] as const;
}

function paintShape(
  ctx: CanvasRenderingContext2D,
  shape: Vector["shapes"][number],
  width: number,
  height: number,
) {
  const [x, y, w, h] = rect(shape.frame, width, height);
  ctx.fillStyle = shape.fill;
  ctx.beginPath();
  if (shape.kind === "Rectangle") ctx.rect(x, y, w, h);
  if (shape.kind === "Ellipse")
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 2 * Math.PI);
  if (shape.kind === "Polygon") {
    shape.points.forEach((point, index) => {
      if (index) ctx.lineTo(x + point.x * w, y + point.y * h);
      else ctx.moveTo(x + point.x * w, y + point.y * h);
    });
    ctx.closePath();
  }
  ctx.fill();
}

function paintText(
  ctx: CanvasRenderingContext2D,
  layer: Text,
  width: number,
  height: number,
) {
  const type = layer.typography;
  ctx.font =
    type.fontWeight +
    " " +
    type.fontSize +
    "px " +
    JSON.stringify(type.fontFamily);
  if (type.fontFamily === "sans-serif")
    ctx.font = type.fontWeight + " " + type.fontSize + "px sans-serif";
  ctx.fillStyle = type.color;
  ctx.textBaseline = "top";
  ctx.textAlign = type.align === "justify" ? "left" : type.align;
  ctx.letterSpacing = type.letterSpacing * type.fontSize + "px";
  const x =
    ctx.textAlign === "center"
      ? width / 2
      : ctx.textAlign === "right"
        ? width
        : 0;
  const lineHeight = type.fontSize * type.lineHeight;
  for (const [index, line] of layer.text.split("\n").entries()) {
    if (index * lineHeight >= height) break;
    ctx.fillText(line, x, index * lineHeight, width);
  }
}

/** Preview and PNG export share precisely the same scene composition. */
export async function renderLayeredArtboard(
  artboard: LayeredArtboard,
  options?: { maxSide?: number; signal?: AbortSignal },
) {
  const { width, height } = artboard;
  const scale = Math.min(
    1,
    (options?.maxSide ?? 4096) / Math.max(width, height),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("当前环境无法渲染图层。");
  ctx.scale(canvas.width / width, canvas.height / height);
  const images = new Map<string, Promise<HTMLCanvasElement>>();
  function load(id: string) {
    const prior = images.get(id);
    if (prior) return prior;
    const next = loadStoredAsset(id).then((asset) => {
      if (!asset?.mime.startsWith("image/"))
        throw new Error("图层原件缺失，请恢复素材后重试。");
      return decodeImage(asset.preview, options?.signal);
    });
    images.set(id, next);
    return next;
  }
  for (const layer of artboard.layers) {
    options?.signal?.throwIfAborted();
    if (!layer.visible || layer.opacity === 0) continue;
    const [x, y, w, h] = rect(layer.frame, width, height);
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    if (layer.kind === "LogoProtection") {
      const source = await load(layer.assetRef);
      const [sx, sy, sw, sh] = rect(layer.frame, source.width, source.height);
      ctx.clearRect(x, y, w, h);
      ctx.drawImage(source, sx, sy, sw, sh, x, y, w, h);
    } else if ("assetRef" in layer) {
      ctx.drawImage(await load(layer.assetRef), x, y, w, h);
    } else if (layer.kind === "Mask") {
      const target = artboard.layers.find(
        (entry) => entry.id === layer.targetLayerId,
      );
      if (target?.visible) {
        const [mask, replacement] = await Promise.all([
          load(layer.maskAssetRef),
          load(layer.replacementAssetRef),
        ]);
        const blend = document.createElement("canvas");
        blend.width = Math.max(1, Math.round(w * scale));
        blend.height = Math.max(1, Math.round(h * scale));
        const overlay = blend.getContext("2d")!;
        overlay.drawImage(replacement, 0, 0, blend.width, blend.height);
        overlay.globalCompositeOperation = "destination-in";
        overlay.drawImage(mask, 0, 0, blend.width, blend.height);
        ctx.drawImage(blend, x, y, w, h);
      }
    } else {
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      if (layer.kind === "EditableText") paintText(ctx, layer, w, h);
      else layer.shapes.forEach((shape) => paintShape(ctx, shape, w, h));
    }
    ctx.restore();
  }
  options?.signal?.throwIfAborted();
  return canvas;
}
