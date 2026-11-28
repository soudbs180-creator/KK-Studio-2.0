export { FloorplanCanvasAdapter } from "./floorplanAdapter.ts";
export type { FloorplanNode } from "./floorplanAdapter.ts";
export { exportCanvasImage } from "./exportCanvas.ts";
export { computeCanvasRenderVisibility } from "./renderVisibility.ts";
export type { CanvasRenderEntry } from "./renderVisibility.ts";
export {
  layeredSceneGraphSchema,
  layeredArtboardSchema,
  layeredSceneLayerSchema,
  layeredFrameSchema,
  layeredImageSchema,
  backgroundLayerSchema,
  editableTextLayerSchema,
  referenceTextOverlaySchema,
  normalizeLayeredSceneGraph,
  serializeLayeredSceneGraph,
  validateReferenceTextOverlay,
} from "./layeredSceneGraph.ts";
export type {
  LayeredSceneGraph,
  LayeredArtboard,
  LayeredSceneLayer,
  EditableTextLayer,
} from "./layeredSceneGraph.ts";
export {
  imageDecompositionRequestSchema,
  imageDecompositionResultSchema,
  requireImageDecompositionPort,
  decomposeImageWithPort,
} from "./imageDecompositionPort.ts";
export type {
  ImageDecompositionRequest,
  ImageDecompositionResult,
  ImageDecompositionPort,
} from "./imageDecompositionPort.ts";

export { bindDirectorBridge } from "./directorBridge.ts";
export { autoLayoutCanvas } from "./autoLayout.ts";
export {
  MAX_FLOORPLAN_BYTES,
  serializeFloorplanFile,
} from "./floorplanFile.ts";
export {
  clampHistoryLimit,
  truncateCanvasHistoryPast,
  getEffectiveLimit,
  useCanvasHistory,
} from "./useCanvasHistory.ts";
export {
  visibleModules,
  toggleModule,
  moduleCopy,
  blueprintHealth,
  askTheMap,
} from "../../domain/blueprintHealth.ts";
export type {
  BlueprintModule,
  BlueprintAudience,
  BlueprintFinding,
  BlueprintWalkStep,
} from "../../domain/blueprintHealth.ts";
export {
  imageLayerLabels,
  insertImageLayer,
  moveImageLayer,
  newLayeredCanvasImage,
  updateImageLayer,
} from "./layeredImageEditing.ts";
export type { ImageLayerKind } from "./layeredImageEditing.ts";
export { renderDesignComposition } from "./renderDesignComposition.ts";
export { renderLayeredArtboard } from "./renderLayeredArtboard.ts";
export { mergeImageDecomposition, mergeLayerSplit } from "./mergeLayerSplit.ts";
export {
  CANVAS_IMAGE_DECOMPOSITION_PORT,
  canvasCapabilitySchemas,
  canvasPlugin,
} from "./plugin.manifest.ts";
export type { CanvasPluginPorts } from "./plugin.manifest.ts";
