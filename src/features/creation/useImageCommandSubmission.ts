import {
  masterGuideFromNode,
  commercialProductReferences,
  prepareCommercialMasterInput,
} from "./commercialMaster.ts";
import { captureCanvasMedia } from "./mediaTaskInput.ts";
import { compileOpticsPrompt } from "../../domain/cameraOptics.ts";
import React, { useRef, type SetStateAction } from "react";
import { isTauri } from "@tauri-apps/api/core";
import type { ImageCapabilityId } from "../../../packages/creation-contracts/index.ts";
import { prepareImageCapabilityInput } from "./imageCapabilitySubmission.ts";
import type { CanvasCollectionItem } from "../../domain/canvasItems.ts";
import { updateProjectChatView } from "../../domain/projectChatUpdate.ts";
import type { ProviderConnection } from "../../domain/providerConnections.ts";
import {
  getDisabledReason,
  getGenerationUiState,
} from "../../domain/uiGovernance.ts";
import { createImageEditRuntime } from "../image-edit/index.ts";
import { compileEditPrompt } from "../image-edit/index.ts";
import { imageCapabilitiesForSelection } from "../models/index.ts";
import { loadStoredAsset, storeGeneratedAsset } from "./assetRepository.ts";
import type { CanvasImageRequest } from "./CanvasImageCommand.ts";
import {
  appendImageTask,
  canvasImageAttachments,
  ImageTaskCommandError,
  prepareImageTask,
} from "./imageTaskCommand.ts";
import {
  createProject,
  emptyDraft,
  type CreateProjectInput,
  type CreationAttachment,
  type CreationDraft,
  type CreationProject,
  type CreationSnapshot,
  type CreationTask,
} from "./model.ts";
import { readProviderConnections } from "./providerRegistry.ts";
import {
  isMissingCredentialError,
  resumeAfterCredential,
  type CredentialResumeResult,
} from "../providers/index.ts";

import type { SaveState } from "./useCreationStorage.ts";
import { rootItemId } from "./useTaskExecution.ts";

export type ImageCommandRequest =
  | {
      origin: "home" | "chat" | "agent" | "plugin";
      input: CreateProjectInput;
    }
  | { origin: "canvas"; input: CanvasImageRequest };

export interface UseImageCommandSubmissionOptions {
  creationRef: React.MutableRefObject<CreationSnapshot>;
  activeProjectIdRef: React.MutableRefObject<string | null | undefined>;
  persistence: {
    state: SaveState;
    flush: () => Promise<void>;
  };
  homeModelConfig: {
    model: string;
    configured: boolean;
  };
  executeTask: (
    projectId: string,
    taskId: string,
    initialProject?: CreationProject,
  ) => Promise<void>;
  cancelTask: (taskId: string) => void;
  commitCreation: (snapshot: CreationSnapshot) => void;
  replaceCanvasItems: (
    action: SetStateAction<CanvasCollectionItem[]>,
  ) => CanvasCollectionItem[];
  onNavigateToWorkspace?: () => void;
  onOpenSettingsProviders?: () => void;
  submitLock?: React.MutableRefObject<boolean>;
  prepareTask?: typeof prepareImageTask;
  capabilitiesInpaint?: boolean;
  imageCapabilities?: Partial<Record<ImageCapabilityId, boolean>>;
  generateFromCanvas?: (options: {
    nodeId: string;
    prompt: string;
    model: string;
    count: number;
    kind: "image" | "text";
    attachments: Array<CreationAttachment & { canvasNodeId: string }>;
    signal?: AbortSignal;
    validate: () => string | undefined;
  }) => Promise<string | undefined>;
}

export interface UseImageCommandSubmissionReturn {
  submitImageCommand: (
    request: ImageCommandRequest,
    onAccepted?: (taskId: string) => void,
    validateAcceptance?: () => string | undefined,
  ) => Promise<string | undefined>;
  submitLock: React.MutableRefObject<boolean>;
}

export function canvasSignature(project: CreationProject, id: string): string {
  return JSON.stringify({
    items: project.items.filter(
      (item) =>
        item.id === id ||
        project.canvas.edges.some(
          (edge) =>
            edge.target === id &&
            edge.kind !== "result" &&
            edge.source === item.id,
        ),
    ),
    edges: project.canvas.edges.filter(
      (edge) => edge.target === id && edge.kind !== "result",
    ),
  });
}

/**
 * 纯逻辑任务提交构造器：可供 Hook 包装或无 UI 上下文时直接调用。
 */
export function createSubmissionLogic(
  options: UseImageCommandSubmissionOptions,
): UseImageCommandSubmissionReturn {
  const {
    creationRef,
    activeProjectIdRef,
    persistence,
    homeModelConfig,
    executeTask,
    cancelTask,
    commitCreation,
    replaceCanvasItems,
    onNavigateToWorkspace,
    onOpenSettingsProviders,
    prepareTask = prepareImageTask,
  } = options;

  const submitLock = options.submitLock ?? { current: false };

  async function submitImageCommand(
    request: ImageCommandRequest,
    onAccepted?: (taskId: string) => void,
    validateAcceptance?: () => string | undefined,
    credentialResumeAttempt = false,
  ): Promise<string | undefined> {
    const preflight = validatePreflight({
      request,
      submitLock,
      persistenceState: persistence.state,
      creationSnapshot: creationRef.current,
      activeProjectId: activeProjectIdRef.current ?? undefined,
      homeModelConfig,
      validateAcceptance,
    });
    if (preflight.error) return preflight.error;

    const { projectId, original, effectivePrompt, codexCanvas } = preflight;
    const signal =
      request.origin === "canvas" ? request.input.signal : undefined;
    const draftAtStart = creationRef.current.homeDraft;

    submitLock.current = true;
    try {
      const canvasFlow = await checkAndHandleCanvasOrigin({
        request,
        original,
        codexCanvas,
        projectId,
        signal,
        creationRef,
        activeProjectIdRef,
        generateFromCanvas: options.generateFromCanvas,
      });
      if (canvasFlow.sourceError) return canvasFlow.sourceError;
      if (codexCanvas) return canvasFlow.earlyReturn;

      const dispatchCapability = await loadInpaintDispatcher(
        options.capabilitiesInpaint,
        request,
      );

      const resolved = await resolveCommandInput(request, original);
      const input = resolved.imageCapability
        ? await prepareImageCapabilityInput(
            resolved,
            loadStoredAsset,
            isTauri() ? "desktop" : "web",
          )
        : resolved;
      if (signal?.aborted) return "已取消提交，草稿和参考图已保留。";

      const { connection, editInputs } = await prepareEditPlan({
        request,
        input,
        original,
        effectivePrompt,
        signal,
        prepareTask,
      });

      const current = projectId
        ? creationRef.current.projects.find((p) => p.id === projectId)
        : undefined;

      const consistencyCheck = validateConsistencyAfterPreflight({
        projectId,
        current,
        activeProjectId: activeProjectIdRef.current ?? undefined,
        signal,
        request,
        original,
        validateAcceptance,
      });
      if (consistencyCheck) return consistencyCheck;

      const base = current ?? createProject(input);
      const guide = input.commercialGuides?.find(
        (entry) => entry.slices?.length,
      );
      const rootSourceId =
        request.origin === "canvas"
          ? request.input.sourceItemId
          : guide
            ? base.items.find(
                (entry) =>
                  entry.commercialSlices && entry.assetId === guide.assetId,
              )?.id
            : (rootItemId(base) ?? undefined);
      if (guide && !rootSourceId)
        throw Error("对应的母图构图已移除，请重新选择。");

      const { nextProject, appendedTaskId } = appendTaskSeries({
        base,
        editInputs,
        connection,
        rootSourceId,
        request,
        current,
        inputPrompt: input.prompt,
        inputAttachments: input.attachments,
      });

      const submitPrepared = async (): Promise<string | undefined> => {
        commitAndDeployProjectState({
          current,
          nextProject,
          baseId: base.id,
          projectId,
          requestOrigin: request.origin,
          draftAtStart,
          creationRef,
          activeProjectIdRef,
          commitCreation,
          replaceCanvasItems,
          onNavigateToWorkspace,
        });

        await persistence.flush();

        const postSaveError = verifyPostSaveSafety({
          validateAcceptance,
          signal,
          projectId,
          activeProjectId: activeProjectIdRef.current ?? undefined,
          cancelTask,
          taskId: appendedTaskId,
          requestOrigin: request.origin,
        });
        if (postSaveError) return postSaveError;

        onAccepted?.(appendedTaskId);
        void executeTask(nextProject.id, appendedTaskId, nextProject);
        return undefined;
      };
      return await dispatchPreparedImageTask(
        nextProject,
        appendedTaskId,
        submitPrepared,
        dispatchCapability,
        connection.kind,
        options.imageCapabilities,
      );
    } catch (error) {
      const canResume =
        !credentialResumeAttempt && isMissingCredentialError(error);
      return await handleSubmissionFailure({
        error,
        canResume,
        replay: async () => {
          // The original operation is replayed from its preflight, so the
          // submit lock must be released first (the outer finally re-clears it).
          submitLock.current = false;
          return submitImageCommand(
            request,
            onAccepted,
            validateAcceptance,
            true,
          );
        },
        signal,
        openSettings: () => onOpenSettingsProviders?.(),
      });
    } finally {
      submitLock.current = false;
    }
  }

  return { submitImageCommand, submitLock };
}

async function resumeSuspendedSubmission(
  error: unknown,
  replay: () => Promise<string | undefined>,
  signal?: AbortSignal,
): Promise<CredentialResumeResult<string | undefined>> {
  if (!isMissingCredentialError(error)) return { resumed: false };
  try {
    return await resumeAfterCredential(error, replay, undefined, signal);
  } catch (replayError) {
    // A replay that fails again keeps the original error for the caller.
    void replayError;
    return { resumed: false };
  }
}

async function handleSubmissionFailure(context: {
  error: unknown;
  canResume: boolean;
  replay: () => Promise<string | undefined>;
  signal?: AbortSignal;
  openSettings: () => void;
}): Promise<string | undefined> {
  if (context.canResume) {
    const outcome = await resumeSuspendedSubmission(
      context.error,
      context.replay,
      context.signal,
    );
    if (outcome.resumed) return outcome.value;
  }
  if (context.error instanceof ImageTaskCommandError && context.error.configure)
    context.openSettings();
  return context.error instanceof Error
    ? context.error.message
    : "无法提交图片任务，当前草稿已保留。";
}

/**
 * 图片命令提交 Hook：负责跨画布、对话、首页与插件等入口的统一任务生成前置校验、Codex/API 派发与草稿落盘。
 */
export function useImageCommandSubmission(
  options: UseImageCommandSubmissionOptions,
): UseImageCommandSubmissionReturn {
  const internalLock = useRef(false);
  return createSubmissionLogic({
    ...options,
    submitLock: options.submitLock ?? internalLock,
    capabilitiesInpaint: options.capabilitiesInpaint ?? true,
  });
}

// ---------------------------------------------------------------------------
// 细粒度校验与派发子函数（控制函数 CC <= 20）
// ---------------------------------------------------------------------------

async function loadInpaintDispatcher(
  enabled: boolean | undefined,
  request: ImageCommandRequest,
) {
  if (!enabled || !request.input.imageEdit?.document.regions.length)
    return undefined;
  return (await import("./inpaintCapabilityDispatch.ts"))
    .dispatchInpaintCapability;
}

interface PreflightParams {
  request: ImageCommandRequest;
  submitLock: React.MutableRefObject<boolean>;
  persistenceState: SaveState;
  creationSnapshot: CreationSnapshot;
  activeProjectId?: string;
  homeModelConfig: { model: string; configured: boolean };
  validateAcceptance?: () => string | undefined;
}

interface PreflightResult {
  error?: string;
  projectId?: string;
  original?: CreationProject;
  effectivePrompt: string;
  codexCanvas: boolean;
}

export function validatePreflightGuards(params: {
  submitLock: React.MutableRefObject<boolean>;
  persistenceState: SaveState;
  validateAcceptance?: () => string | undefined;
}): string | undefined {
  const initialBlock = params.validateAcceptance?.();
  if (initialBlock) return initialBlock;
  if (params.submitLock.current) return "正在提交图片任务，请稍候。";
  if (!["saved", "saving"].includes(params.persistenceState))
    return "请先处理项目读取或保存提示，当前未提交生成。";
  return undefined;
}

function resolvePromptForSubmission(request: ImageCommandRequest): {
  prompt: string;
  error?: string;
} {
  let effectivePrompt = request.input.prompt;
  if (request.origin === "canvas" && request.input.imageEdit) {
    try {
      const compiled = compileEditPrompt(
        effectivePrompt,
        request.input.imageEdit.document,
      );
      if (!effectivePrompt.trim() && compiled.instructions.length) {
        effectivePrompt = "按已确认的区域修改意见编辑图片。";
      }
    } catch (error) {
      return {
        prompt: "",
        error: error instanceof Error ? error.message : "区域引用无效。",
      };
    }
  }
  return { prompt: effectivePrompt };
}

export function checkSubmissionUiReadiness(options: {
  effectivePrompt: string;
  request: ImageCommandRequest;
  codexCanvas: boolean;
  homeModelConfig: { model: string; configured: boolean };
  activeTask?: CreationTask;
}): string | undefined {
  const { effectivePrompt, request, codexCanvas, homeModelConfig, activeTask } =
    options;
  const isAgent = request.origin === "agent";
  const capability = Boolean(
    request.input.imageCapability && request.input.providerConnectionId,
  );
  const modelConfigured =
    isAgent ||
    codexCanvas ||
    capability ||
    Boolean(request.input.providerConnectionId) ||
    homeModelConfig.configured;
  const serviceConfigured =
    isAgent ||
    codexCanvas ||
    capability ||
    Boolean(request.input.providerConnectionId) ||
    (homeModelConfig.configured && Boolean(request.input.model.trim()));
  const online = typeof navigator === "undefined" ? true : navigator.onLine;

  const taskStatus = activeTask
    ? activeTask.status === "queued"
      ? ("queued" as const)
      : ("running" as const)
    : undefined;

  const uiState = getGenerationUiState({
    prompt: effectivePrompt,
    inputValid: Boolean(effectivePrompt.trim()),
    modelConfigured,
    quotaAvailable: true,
    online,
    serviceConfigured,
    taskStatus,
  });

  if (uiState !== "ready" && !isAgent) {
    return getDisabledReason(uiState) ?? "当前任务暂不可提交。";
  }
  return undefined;
}

function validatePreflight(params: PreflightParams): PreflightResult {
  const guardError = validatePreflightGuards(params);
  if (guardError)
    return { error: guardError, effectivePrompt: "", codexCanvas: false };

  const { request, creationSnapshot, activeProjectId, homeModelConfig } =
    params;
  const projectId = request.origin === "home" ? undefined : activeProjectId;
  const original = creationSnapshot.projects.find(
    (project) => project.id === projectId,
  );
  if (request.origin !== "home" && !original) {
    return {
      error: "请先新建或打开项目。",
      effectivePrompt: "",
      codexCanvas: false,
    };
  }

  const { prompt: effectivePrompt, error: promptError } =
    resolvePromptForSubmission(request);
  if (promptError)
    return { error: promptError, effectivePrompt: "", codexCanvas: false };

  const activeTask = original?.tasks.find(
    (task) => task.status === "queued" || task.status === "running",
  );
  if (hasUnresolvedCapability(original, request))
    return {
      error: "原任务受理状态未知，请查询原任务；当前不会重复提交。",
      effectivePrompt,
      codexCanvas: false,
    };
  const codexCanvas = Boolean(
    request.origin === "canvas" &&
    !request.input.imageCapability &&
    original?.items.some(
      (item) =>
        item.id === request.input.sourceItemId &&
        item.generationSource === "codex",
    ),
  );

  const readinessError = checkSubmissionUiReadiness({
    effectivePrompt,
    request,
    codexCanvas,
    homeModelConfig,
    activeTask,
  });
  if (readinessError) {
    return { error: readinessError, effectivePrompt, codexCanvas };
  }

  return { projectId, original, effectivePrompt, codexCanvas };
}

async function checkAndHandleCanvasOrigin(options: {
  request: ImageCommandRequest;
  original?: CreationProject;
  codexCanvas: boolean;
  projectId?: string;
  signal?: AbortSignal;
  creationRef: React.MutableRefObject<CreationSnapshot>;
  activeProjectIdRef: React.MutableRefObject<string | null | undefined>;
  generateFromCanvas?: UseImageCommandSubmissionOptions["generateFromCanvas"];
}): Promise<{ earlyReturn?: string | undefined; sourceError?: string }> {
  if (options.request.origin !== "canvas") return {};
  const {
    request,
    original,
    codexCanvas,
    projectId,
    signal,
    creationRef,
    activeProjectIdRef,
  } = options;

  const sourceId = request.input.sourceItemId;
  const source = original?.items.find((item) => item.id === sourceId);
  if (!source || !["image", "text", "video", "audio"].includes(source.kind)) {
    return { sourceError: "来源节点已删除或不支持，当前未提交生成。" };
  }

  if (codexCanvas) {
    const sourceSig = canvasSignature(original!, source.id);
    const result = await submitCodexCanvasFlow({
      requestInput: request.input,
      original: original!,
      source,
      sourceSig,
      generateFromCanvas: options.generateFromCanvas,
      projectId,
      signal,
      creationRef,
      activeProjectIdRef,
    });
    return { earlyReturn: result };
  }

  return {};
}

interface CodexCanvasFlowParams {
  generateFromCanvas?: UseImageCommandSubmissionOptions["generateFromCanvas"];
  requestInput: CanvasImageRequest;
  original: CreationProject;
  source: CanvasCollectionItem;
  sourceSig: string;
  projectId?: string;
  signal?: AbortSignal;
  creationRef: React.MutableRefObject<CreationSnapshot>;
  activeProjectIdRef: React.MutableRefObject<string | null | undefined>;
}

async function submitCodexCanvasFlow(
  params: CodexCanvasFlowParams,
): Promise<string | undefined> {
  const {
    requestInput,
    original,
    source,
    sourceSig,
    projectId,
    signal,
    creationRef,
    activeProjectIdRef,
  } = params;

  if (requestInput.imageEdit?.document.regions.length)
    return "Codex 卡片暂不支持局部区域编辑，请选择支持编辑的 API 连接。";

  const validate = () => {
    if (signal?.aborted) return "已取消提交，草稿和参考图已保留。";
    const current = creationRef.current.projects.find(
      (project) => project.id === projectId,
    );
    if (!current || activeProjectIdRef.current !== projectId)
      return "项目已切换，当前未提交生成。";
    if (
      current.tasks.some(
        (task) => task.status === "queued" || task.status === "running",
      )
    )
      return "已有任务正在执行，当前未重复提交。";
    if (canvasSignature(current, source.id) !== sourceSig)
      return "节点或参考图在检查期间发生变化，请重新提交；当前内容已保留。";
    return undefined;
  };

  const beforeRead = validate();
  if (beforeRead) return beforeRead;

  const attachments = await canvasImageAttachments(original, source);
  if (source.kind === "text" && attachments.length)
    return "Codex 文本卡片暂不接收参考图片，请在右侧 Agent 面板提交。";

  const afterRead = validate();
  if (afterRead) return afterRead;

  if (!params.generateFromCanvas)
    return "Codex 执行入口不可用，请重新打开项目。";
  return params.generateFromCanvas({
    nodeId: source.id,
    prompt: source.parameters?.optics
      ? `${requestInput.prompt}\n摄影机：${compileOpticsPrompt(source.parameters.optics)}`
      : requestInput.prompt,
    model: requestInput.model,
    count: requestInput.count,
    kind: source.kind as "image" | "text",
    attachments: attachments.map((attachment) => ({
      ...attachment,
      canvasNodeId: attachment.id,
    })),
    signal,
    validate,
  });
}

async function resolveCommandInput(
  request: ImageCommandRequest,
  original?: CreationProject,
): Promise<CreateProjectInput> {
  if (request.origin !== "canvas") return structuredClone(request.input);

  const sourceItemId = request.input.sourceItemId;
  const source = original!.items.find((item) => item.id === sourceItemId)!;
  if (source.kind === "file") throw new Error("文件节点不执行媒体生成任务。");

  const master =
    !request.input.imageEdit && !request.input.imageCapability
      ? masterGuideFromNode(source)
      : undefined;
  if (master) {
    return {
      kind: "image",
      prompt: request.input.prompt || master.prompt,
      model: request.input.model,
      outputCount: request.input.count,
      privacyMode: original!.composerDraft.privacyMode,
      providerConnectionId:
        request.input.providerConnectionId ?? source.providerConnectionId,
      attachments: await commercialProductReferences(master),
      commercialGuides: [master],
    };
  }
  const attachments = request.input.imageCapability
    ? []
    : source.kind === "text"
      ? []
      : await canvasImageAttachments(original!, source);

  const imageOperation =
    request.input.imageEdit?.document.regions.length &&
    imageCapabilitiesForSelection(
      {
        source: "api",
        model: request.input.model,
        connectionId:
          source.providerConnectionId ??
          original!.composerDraft.providerConnectionId,
      },
      readProviderConnections(),
    ).operations.inpaint === "supported"
      ? ("inpaint" as const)
      : undefined;

  return {
    prompt: source.parameters?.optics
      ? `${request.input.prompt}\n摄影机：${compileOpticsPrompt(source.parameters.optics)}`
      : request.input.prompt,
    model: request.input.model,
    providerConnectionId:
      request.input.providerConnectionId ?? source.providerConnectionId,
    kind: source.kind,
    media: captureCanvasMedia(source),
    attachments,
    outputCount: request.input.count,
    imageCapability: request.input.imageCapability,
    privacyMode: original!.composerDraft.privacyMode,
    imageSize:
      source.kind !== "image" || source.assetId
        ? undefined
        : source.parameters?.imageSize,
    imageOperation,
  };
}

interface EditPlanParams {
  request: ImageCommandRequest;
  input: CreateProjectInput;
  original?: CreationProject;
  effectivePrompt: string;
  signal?: AbortSignal;
  prepareTask?: typeof prepareImageTask;
}

async function prepareEditPlan(params: EditPlanParams): Promise<{
  connection: ProviderConnection;
  editInputs: CreateProjectInput[];
}> {
  const {
    request,
    input,
    original,
    effectivePrompt,
    signal,
    prepareTask = prepareImageTask,
  } = params;

  const hasMaster = input.commercialGuides?.some(
    (guide) => guide.slices?.length,
  );
  const connection = await prepareTask(
    {
      ...input,
      prompt: effectivePrompt,
      imageSize: hasMaster ? undefined : input.imageSize,
    },
    original,
  );

  if (hasMaster) {
    const prepared = await prepareCommercialMasterInput(input, connection);
    await prepareTask(prepared, original);
    return { connection, editInputs: [prepared] };
  }

  const editSource =
    request.origin === "canvas"
      ? original?.items.find((item) => item.id === request.input.sourceItemId)
      : undefined;

  const editRequest =
    request.origin === "canvas" && !input.imageCapability
      ? (request.input.imageEdit ??
        (editSource?.assetId && editSource.kind === "image"
          ? { document: { width: 1, height: 1, regions: [] } }
          : undefined))
      : undefined;

  const editInputs =
    editRequest && editSource && original
      ? await prepareEditInputs(
          input,
          editSource,
          original,
          connection,
          editRequest,
          signal,
        )
      : [input];

  for (const editInput of editInputs) await prepareTask(editInput, original);

  return { connection, editInputs };
}

interface ConsistencyParams {
  projectId?: string;
  current?: CreationProject;
  activeProjectId?: string;
  signal?: AbortSignal;
  request: ImageCommandRequest;
  original?: CreationProject;
  validateAcceptance?: () => string | undefined;
}

function hasUnresolvedCapability(
  project: CreationProject | undefined,
  request: ImageCommandRequest,
) {
  return (
    request.origin === "canvas" &&
    request.input.imageCapability &&
    project?.tasks.some(
      (task) =>
        task.sourceItemId === request.input.sourceItemId &&
        task.imageCapability?.capabilityId ===
          request.input.imageCapability?.capabilityId &&
        (task.status === "unknown" || task.submissionState === "unknown"),
    )
  );
}

function validateConsistencyAfterPreflight(
  params: ConsistencyParams,
): string | undefined {
  const {
    projectId,
    current,
    activeProjectId,
    signal,
    request,
    original,
    validateAcceptance,
  } = params;

  if (signal?.aborted) return "已取消提交，草稿和参考图已保留。";
  if (hasUnresolvedCapability(current, request))
    return "原任务受理状态未知，请查询原任务；当前不会重复提交。";

  if (projectId && (!current || activeProjectId !== projectId))
    return "项目已切换，当前未提交生成。";

  if (
    current?.tasks.some(
      (task) => task.status === "queued" || task.status === "running",
    )
  )
    return "已有任务正在执行，当前未重复提交。";

  if (request.origin === "canvas" && current && original) {
    const sourceItemId = request.input.sourceItemId;
    const originalSig = canvasSignature(original, sourceItemId);
    if (canvasSignature(current, sourceItemId) !== originalSig)
      return "节点或参考图在检查期间发生变化，请重新提交；当前内容已保留。";
  }

  const acceptanceBlock = validateAcceptance?.();
  if (acceptanceBlock) return acceptanceBlock;

  if (
    request.origin === "chat" &&
    current?.activeChatId !== original?.activeChatId
  )
    return "聊天已切换，未提交；原聊天草稿仍保留。";

  return undefined;
}

interface AppendTaskParams {
  base: CreationProject;
  editInputs: CreateProjectInput[];
  connection: ProviderConnection;
  rootSourceId?: string;
  request: ImageCommandRequest;
  current?: CreationProject;
  inputPrompt: string;
  inputAttachments: CreateProjectInput["attachments"];
}

function appendTaskSeries(params: AppendTaskParams): {
  nextProject: CreationProject;
  appendedTaskId: string;
} {
  const {
    base,
    editInputs,
    connection,
    rootSourceId,
    request,
    current,
    inputPrompt,
    inputAttachments,
  } = params;

  const firstAppended = appendImageTask(
    base,
    editInputs[0],
    connection,
    rootSourceId,
  );
  let nextProject: CreationProject = firstAppended.project;

  for (const editInput of editInputs.slice(1)) {
    nextProject = appendImageTask(
      nextProject,
      editInput,
      connection,
      rootSourceId,
    ).project;
  }

  if (request.origin === "chat") {
    nextProject = updateProjectChatView(nextProject, () => ({
      ...nextProject,
      prompt: inputPrompt,
      attachments: inputAttachments,
      messages: [
        ...current!.messages,
        {
          id: `${base.id}-message-${firstAppended.task.id}`,
          taskId: firstAppended.task.id,
          role: "user",
          content: inputPrompt,
          createdAt: Date.now(),
        },
      ],
    }));
  }

  return {
    nextProject,
    appendedTaskId: firstAppended.task.id,
  };
}

function commitAndDeployProjectState(options: {
  current?: CreationProject;
  nextProject: CreationProject;
  baseId: string;
  projectId?: string;
  requestOrigin: string;
  draftAtStart: CreationDraft;
  creationRef: React.MutableRefObject<CreationSnapshot>;
  activeProjectIdRef: React.MutableRefObject<string | null | undefined>;
  commitCreation: (snapshot: CreationSnapshot) => void;
  replaceCanvasItems: (
    action: SetStateAction<CanvasCollectionItem[]>,
  ) => CanvasCollectionItem[];
  onNavigateToWorkspace?: () => void;
}): void {
  const {
    current,
    nextProject,
    baseId,
    projectId,
    requestOrigin,
    draftAtStart,
    creationRef,
    activeProjectIdRef,
    commitCreation,
    replaceCanvasItems,
    onNavigateToWorkspace,
  } = options;

  commitCreation({
    ...creationRef.current,
    projects: current
      ? creationRef.current.projects.map((project) =>
          project.id === projectId ? nextProject : project,
        )
      : [nextProject, ...creationRef.current.projects],
    activeProjectId: current ? creationRef.current.activeProjectId : baseId,
    homeDraft:
      requestOrigin === "home" && creationRef.current.homeDraft === draftAtStart
        ? emptyDraft()
        : creationRef.current.homeDraft,
  });

  if (!current || activeProjectIdRef.current === projectId) {
    replaceCanvasItems(nextProject.items);
  }

  if (!current) {
    performWorkspaceTransition(onNavigateToWorkspace);
  }
}

function verifyPostSaveSafety(options: {
  validateAcceptance?: () => string | undefined;
  signal?: AbortSignal;
  projectId?: string;
  activeProjectId?: string;
  cancelTask: (id: string) => void;
  taskId: string;
  requestOrigin?: string;
}): string | undefined {
  const {
    validateAcceptance,
    signal,
    projectId,
    activeProjectId,
    cancelTask,
    taskId,
    requestOrigin,
  } = options;

  const afterSaveBlock = validateAcceptance?.();
  if (afterSaveBlock) {
    cancelTask(taskId);
    return afterSaveBlock;
  }
  if (
    signal?.aborted ||
    (requestOrigin !== "chat" && projectId && activeProjectId !== projectId)
  ) {
    cancelTask(taskId);
    return "已取消提交，任务未发送。";
  }
  return undefined;
}

function performWorkspaceTransition(onNavigate?: () => void): void {
  if (typeof document !== "undefined" && "startViewTransition" in document) {
    (
      document as Document & {
        startViewTransition: (cb: () => void) => void;
      }
    ).startViewTransition(() => {
      onNavigate?.();
    });
  } else {
    onNavigate?.();
  }
}

const { prepareEditInputs } = createImageEditRuntime({
  read: loadStoredAsset,
  write: storeGeneratedAsset,
});

async function dispatchPreparedImageTask(
  nextProject: CreationProject,
  appendedTaskId: string,
  submitPrepared: () => Promise<string | undefined>,
  dispatchCapability: Awaited<ReturnType<typeof loadInpaintDispatcher>>,
  connectionKind: ProviderConnection["kind"],
  imageCapabilities: UseImageCommandSubmissionOptions["imageCapabilities"],
): Promise<string | undefined> {
  const projectId = nextProject.id;
  const preparedTask = nextProject.tasks.find(
    (task) => task.id === appendedTaskId,
  )!;
  if (preparedTask.imageCapability) {
    const { dispatchImageCapability } =
      await import("./imageCapabilityDispatch.ts");
    await dispatchImageCapability({
      projectId: projectId,
      task: preparedTask,
      submit: submitPrepared,
      enabled: imageCapabilities,
    });
    return undefined;
  }
  if (dispatchCapability && preparedTask.imageEdit) {
    await dispatchCapability({
      projectId: projectId,
      task: preparedTask,
      adapter: connectionKind === "local_comfyui" ? "comfyui" : "provider-api",
      submit: submitPrepared,
    });
    return undefined;
  }
  return await submitPrepared();
}
