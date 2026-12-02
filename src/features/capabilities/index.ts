// Public contract entry for feature: capabilities
export { PluginHost } from "./pluginHost.ts";
export type {
  PluginCleanup,
  PluginContext,
  PluginFactory,
  PluginHostOptions,
  PluginInstance,
  PluginSlotRenderer,
  PluginState,
  PluginStatus,
} from "./pluginHostTypes.ts";
export {
  CapabilityRegistry,
  CapabilityRegistryError,
} from "./capabilityRegistry.ts";
export type {
  CapabilityConstraints,
  CapabilityExecutionContext,
  CapabilityExecutor,
  CapabilityParser,
  CapabilityResolution,
  CapabilityFallbackEvent,
} from "./capabilityRegistry.ts";
export {
  inpaintCapabilityManifest,
  executeInpaintCapability,
} from "./inpaintCapability.ts";

export {
  outpaintCapabilityManifest,
  executeOutpaintCapability,
} from "./outpaintCapability.ts";

export {
  upscaleCapabilityManifest,
  executeUpscaleCapability,
} from "./upscaleCapability.ts";

export {
  layerSplitCapabilityManifest,
  executeLayerSplitCapability,
} from "./layerSplitCapability.ts";

export {
  gridSplitCapabilityManifest,
  executeGridSplitCapability,
  gridSplitTaskReferenceParser,
  registerGridSplitPlanner,
  resetGridSplitPlanner,
  registerGridSplitTaskPort,
  resetGridSplitTaskPort,
} from "./gridSplitCapability.ts";
export type {
  GridSplitCapabilityInput,
  GridSplitPlannerPort,
  GridSplitRequest,
  GridSplitPlanView,
  GridSplitCellView,
  GridSplitCropView,
  GridSplitLineageView,
  GridSplitBinding,
  GridSplitOperationRecord,
  GridSplitBoundTask,
  GridSplitTaskPort,
  GridOuterMarginInput,
  GridGutterInput,
  GridMarginValue,
  GridGutterValue,
} from "./gridSplitCapability.ts";

export {
  visionCaptionCapabilityManifest,
  executeVisionCaptionCapability,
  captionImage,
  visionCaptionAdapters,
  dispatchVisionCaption,
  registerVisionCaptionExecutor,
  resetVisionCaptionExecutors,
  DEFAULT_VISION_CAPTION_TIMEOUT_MS,
  type VisionCaptionInput,
  type VisionCaptionAdapter,
  type VisionCaptionAdapterKey,
  type InjectedVisionKey,
  type VisionMultimodalExecutor,
  type VisionMultimodalContext,
  type VisionCaptionDispatchOptions,
  type VisionCaptionDispatchResult,
  type VisionCaptionFallbackReason,
} from "./visionCaption.ts";
export { createImageCapabilityRegistry } from "./imageCapabilityRegistry.ts";

export { UniversalExternalAppBridge } from "./externalBridge.ts";
export type {
  ExternalSoftwareType,
  ExternalActionType,
  ExternalActionRequest,
  ExternalActionResult,
  ExternalBridgeExecutorResult,
  ExternalBridgeProbeOptions,
  SoftwareInstallationProfile,
} from "./externalBridge.ts";

export {
  checkCapabilityCompositionCompatibility,
  autoInsertConverterSteps,
  executeCapabilityComposition,
  type CapabilityConversionRule,
  type CapabilityComposerTarget,
  type CapabilityCompositionExecutionOptions,
  type CapabilityCompositionResult,
} from "./capabilityComposer.ts";
