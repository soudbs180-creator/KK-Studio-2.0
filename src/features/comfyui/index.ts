export { supportsComfyDevice } from "./device.ts";
// Public contract entry for feature: comfyui
export {
  workflowParameters,
  updateWorkflowParameter,
} from "./workflowParameters.ts";
export {
  default as ComfyWorkflowParameters,
  mediaFormTitle,
} from "./ComfyWorkflowParameters.tsx";
export {
  default as ComfyWorkflowConnection,
  ComfyOfflineActions,
  getComfyStatusText,
} from "./ComfyWorkflowConnection.tsx";
export { readEditorSnapshot } from "./editorSnapshot.ts";
export { useComfyEditorBridge } from "./useComfyEditorBridge.ts";
export {
  workflowOutputs,
  workflowFailures,
  createWorkflowDelivery,
  workflowOutputId,
} from "./workflowOutputs.ts";
export type { WorkflowOutput, WorkflowDelivery } from "./workflowOutputs.ts";
export { nativeComfyRuntime, scopeComfyRuntime } from "./nativeRuntime.ts";
export {
  normalizeComfyEndpoint,
  DEFAULT_COMFY_ENDPOINT,
} from "./comfyEndpoint.ts";
export type { ComfyRuntimePort, ComfyProcessStatus } from "./nativeRuntime.ts";
export { watchWorkflow } from "./workflowSession.ts";
export {
  isWorkflowRejection,
  queueSavedWorkflow,
  validateExecutableWorkflow,
} from "./queueWorkflow.ts";
export { parseComfyUiProgressMessage } from "./comfyUiProgress.ts";
export type { ComfyUiProgressState } from "./comfyUiProgress.ts";
export { useLocalWorkflows } from "./useLocalWorkflows.ts";
export {
  workflowRecordSchema,
  parseComfyWorkflow,
  createStarterWorkflow,
  createLocalStarterWorkflow,
  readLocalWorkflows,
  writeLocalWorkflows,
  createImportedWorkflow,
  workflowToJson,
} from "./workflowRegistry.ts";
export type {
  ComfyWorkflow,
  WorkflowRecord,
  WorkflowParseResult,
} from "./workflowRegistry.ts";
export { createComfyImageDecompositionPort } from "./imageDecompositionAdapter.ts";
export type {
  ComfyDecompositionImageRef,
  ComfyImageDecompositionPort,
  ComfyImageDecompositionPortOptions,
  ComfyImageDecompositionRequest,
} from "./imageDecompositionAdapter.ts";
export const COMFYUI_ROOT_STORAGE_KEY = "kk-comfyui-root-path";
export function saveComfyRoot(root: string) {
  localStorage.setItem(COMFYUI_ROOT_STORAGE_KEY, root);
  window.dispatchEvent(new Event(COMFYUI_ROOT_STORAGE_KEY));
}

export { createMultiShotWorkflow } from "./multiShotVideo.ts";
