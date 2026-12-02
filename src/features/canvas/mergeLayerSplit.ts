import {
  layeredCanvasImageSchema,
  type LayeredCanvasImage,
  type LayeredSceneLayer,
} from "./layeredSceneGraph.ts";
import { newLayeredCanvasImage } from "./layeredImageEditing.ts";
import {
  imageDecompositionResultSchema,
  type ImageDecompositionResult,
} from "./imageDecompositionPort.ts";

export function mergeLayerSplit(
  current: LayeredCanvasImage | undefined,
  split: {
    source: string;
    foreground: string;
    background: string;
    width: number;
    height: number;
    taskId: string;
  },
) {
  return mergeSplitLayers(
    current,
    { assetRef: split.source, width: split.width, height: split.height },
    split.background,
    {
      kind: "SubjectForeground",
      id: crypto.randomUUID(),
      assetRef: split.foreground,
      frame: { x: 0, y: 0, width: 1, height: 1 },
      locked: false,
      opacity: 1,
      visible: true,
    },
    [],
    split.taskId,
  );
}

/** The host archives raster outputs and rechecks the target before committing. */
export function mergeImageDecomposition(
  current: LayeredCanvasImage | undefined,
  rawResult: unknown,
  taskId: string,
) {
  const result = imageDecompositionResultSchema.parse(rawResult);
  return mergeSplitLayers(
    current,
    result.sourceImage,
    result.background.assetRef,
    result.subjectForeground,
    result.editableText,
    taskId,
  );
}

function mergeSplitLayers(
  current: LayeredCanvasImage | undefined,
  source: ImageDecompositionResult["sourceImage"],
  backgroundAssetId: string,
  subject: ImageDecompositionResult["subjectForeground"],
  editableText: ImageDecompositionResult["editableText"],
  taskId: string,
) {
  const document =
    current ??
    newLayeredCanvasImage(source.assetRef, source.width, source.height);
  const { artboard } = document;
  if (
    document.sourceAssetId !== source.assetRef ||
    artboard.width !== source.width ||
    artboard.height !== source.height
  )
    throw new Error("拆分尺寸与当前图层不一致，已保留原图。");
  if (document.splitTaskId === taskId) return document;

  const [background, ...otherLayers] = artboard.layers;
  if (background.kind !== "Background")
    throw new Error("拆分缺少背景图层，已保留原图。");
  const layers: LayeredSceneLayer[] = [
    { ...background, assetRef: backgroundAssetId },
    ...otherLayers,
  ];
  const index = layers.findIndex((layer) => layer.kind === "SubjectForeground");
  const foreground = layers[index];
  if (foreground?.kind === "SubjectForeground") {
    layers[index] = { ...foreground, assetRef: subject.assetRef };
  } else {
    layers.splice(1, 0, subject);
  }
  const logoIndex = layers.findIndex(
    (layer) => layer.kind === "LogoProtection",
  );
  layers.splice(
    logoIndex === -1 ? layers.length : logoIndex,
    0,
    ...editableText,
  );

  return layeredCanvasImageSchema.parse({
    ...document,
    splitTaskId: taskId,
    artboard: { ...artboard, layers },
  });
}
