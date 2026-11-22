import {
  layeredCanvasImageSchema,
  type LayeredCanvasImage,
  type LayeredSceneLayer,
} from "./layeredSceneGraph.ts";

const fullFrame = { x: 0, y: 0, width: 1, height: 1 };
export type ImageLayerKind = "EditableText" | "Vector" | "LogoProtection";

export const imageLayerLabels: Record<LayeredSceneLayer["kind"], string> = {
  Background: "原始背景",
  SubjectForeground: "主体前景",
  LogoProtection: "LOGO 保护",
  EditableText: "品牌文案",
  Vector: "装饰与形状",
  Mask: "蒙版",
};

export function newLayeredCanvasImage(
  sourceAssetId: string,
  width: number,
  height: number,
): LayeredCanvasImage {
  return layeredCanvasImageSchema.parse({
    sourceAssetId,
    artboard: {
      id: crypto.randomUUID(),
      width,
      height,
      workflowAttachments: [],
      layers: [
        {
          id: crypto.randomUUID(),
          kind: "Background",
          assetRef: sourceAssetId,
          frame: fullFrame,
          locked: true,
          visible: true,
          opacity: 1,
        },
      ],
    },
  });
}

export function insertImageLayer(
  document: LayeredCanvasImage,
  kind: ImageLayerKind,
  id: string,
) {
  const { artboard } = document;
  const common = {
    id,
    locked: false,
    visible: true,
    opacity: 1,
    frame: { x: 0.1, y: 0.1, width: 0.8, height: 0.25 },
  };
  let layer: LayeredSceneLayer;
  if (kind === "EditableText") {
    layer = {
      ...common,
      kind,
      role: "brand_copy",
      text: "品牌文案",
      typography: {
        fontFamily: "sans-serif",
        fontSize: Math.max(1, Math.min(4096, artboard.height / 10)),
        fontWeight: 600,
        lineHeight: 1.2,
        letterSpacing: 0,
        align: "left",
        color: "#ffffff",
      },
    };
  } else if (kind === "Vector") {
    layer = {
      ...common,
      kind,
      frame: { x: 0.2, y: 0.45, width: 0.6, height: 0.3 },
      shapes: [
        {
          id: crypto.randomUUID(),
          kind: "Rectangle",
          frame: fullFrame,
          fill: "#3458a4",
        },
      ],
    };
  } else {
    layer = {
      ...common,
      kind,
      locked: true,
      visible: true,
      opacity: 1,
      assetRef: document.sourceAssetId,
      frame: { x: 0.1, y: 0.1, width: 0.2, height: 0.2 },
    };
  }
  const layers = [...artboard.layers];
  const logoIndex = layers.findIndex(
    (entry) => entry.kind === "LogoProtection",
  );
  layers.splice(
    kind !== "LogoProtection" && logoIndex !== -1 ? logoIndex : layers.length,
    0,
    layer,
  );
  return layeredCanvasImageSchema.parse({
    ...document,
    artboard: { ...artboard, layers },
  });
}

export function moveImageLayer(
  document: LayeredCanvasImage,
  id: string,
  direction: 1 | -1,
) {
  const layers = [...document.artboard.layers];
  const index = layers.findIndex((layer) => layer.id === id);
  const target = index + direction;
  if (
    !layers[index] ||
    !layers[target] ||
    layers[index].locked ||
    layers[target].locked
  )
    return document;
  [layers[index], layers[target]] = [layers[target], layers[index]];
  const next = layeredCanvasImageSchema.safeParse({
    ...document,
    artboard: { ...document.artboard, layers },
  });
  return next.success ? next.data : document;
}

export function updateImageLayer(
  document: LayeredCanvasImage,
  next: LayeredSceneLayer,
) {
  const layers = document.artboard.layers.map((layer) => {
    if (layer.id !== next.id || layer.kind !== next.kind) return layer;
    if (!layer.locked) return next;
    return layer.kind === "LogoProtection"
      ? { ...layer, frame: next.frame }
      : layer;
  });
  return layeredCanvasImageSchema.parse({
    ...document,
    artboard: { ...document.artboard, layers },
  });
}
