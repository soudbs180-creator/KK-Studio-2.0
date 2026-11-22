// SPDX-License-Identifier: MIT
import { z } from "zod";
import type { ComfyRuntimePort } from "./nativeRuntime.ts";
import { assertSafeWorkflowPayload } from "./queueWorkflow.ts";

const MAX_COMFY_WORKFLOW_BYTES = 256 * 1024;
const DEFAULT_PORT_ID = "comfyui.image-decomposition.v1";
const DEFAULT_POLL_INTERVAL_MS = 500;
const DEFAULT_TIMEOUT_MS = 120_000;
const PROMPT_ID_PATTERN = /^[A-Za-z0-9_-]{1,160}$/;

const layerIdSchema = z.string().trim().min(1).max(160);

const comfyDecompositionImageSchema = z.strictObject({
  assetRef: layerIdSchema,
  width: z.number().finite().positive().max(32768).int(),
  height: z.number().finite().positive().max(32768).int(),
});

const comfyDecompositionRequestSchema = z.strictObject({
  image: comfyDecompositionImageSchema,
  sourceKind: z.enum(["original", "finished"]),
  parameters: z.strictObject({
    maxTextLayers: z.number().int().min(0).max(64),
    subjectHint: z.string().trim().min(1).max(1000).optional(),
  }),
});

const comfyDecompositionResultSchema = z.strictObject({
  sourceImage: comfyDecompositionImageSchema,
  background: z.looseObject({
    id: layerIdSchema,
    kind: z.literal("Background"),
  }),
  subjectForeground: z.looseObject({
    id: layerIdSchema,
    kind: z.literal("SubjectForeground"),
  }),
  editableText: z
    .array(
      z.looseObject({
        id: layerIdSchema,
        kind: z.literal("EditableText"),
      }),
    )
    .max(64),
});

const promptResponseSchema = z.object({
  prompt_id: z.string().regex(PROMPT_ID_PATTERN),
});

export interface ComfyDecompositionImageRef {
  readonly assetRef: string;
  readonly width: number;
  readonly height: number;
}

export interface ComfyImageDecompositionRequest {
  readonly image: ComfyDecompositionImageRef;
  readonly sourceKind: "original" | "finished";
  readonly parameters: {
    readonly maxTextLayers: number;
    readonly subjectHint?: string;
  };
}

export interface ComfyImageDecompositionPort {
  readonly id: string;
  decompose(
    request: ComfyImageDecompositionRequest,
    signal?: AbortSignal,
  ): Promise<unknown>;
}

export interface ComfyImageDecompositionPortOptions {
  readonly id?: string;
  readonly runtime: Pick<ComfyRuntimePort, "json" | "endpoint">;
  readonly clientId: string;
  readonly workflow?: Record<string, unknown>;
  readonly buildWorkflow?: (
    request: ComfyImageDecompositionRequest,
  ) => Record<string, unknown>;
  readonly outputNodeId?: string;
  readonly parseHistoryOutput?: (
    entry: unknown,
    request: ComfyImageDecompositionRequest,
  ) => unknown;
  readonly pollIntervalMs?: number;
  readonly timeoutMs?: number;
  readonly createSubmissionId?: () => string;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function abortReason(signal: AbortSignal): Error {
  const reason = signal.reason;
  if (reason instanceof Error) return reason;
  if (typeof reason === "string" && reason.trim()) return new Error(reason);
  return new Error("COMFYUI_IMAGE_DECOMPOSITION_ABORTED");
}

function raceAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortReason(signal));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      cleanup();
      reject(abortReason(signal));
    };
    const cleanup = () => signal.removeEventListener("abort", onAbort);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        cleanup();
        resolve(value);
      },
      (error) => {
        cleanup();
        reject(error);
      },
    );
  });
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(abortReason(signal));
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => {
        cleanup();
        resolve();
      },
      Math.max(0, ms),
    );
    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      reject(abortReason(signal!));
    };
    const cleanup = () => signal?.removeEventListener("abort", onAbort);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function tryJsonCandidate(value: unknown): unknown {
  if (Array.isArray(value) && value.length === 1) {
    return tryJsonCandidate(value[0]);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    try {
      return JSON.parse(trimmed) as unknown;
    } catch {
      return undefined;
    }
  }
  return value && typeof value === "object" ? value : undefined;
}

function extractNodeCandidate(nodeOutput: unknown): unknown {
  const node = asRecord(nodeOutput);
  for (const key of ["layered_scene", "decomposition", "scene", "result"]) {
    const parsed = tryJsonCandidate(node[key]);
    if (parsed !== undefined) return parsed;
  }
  const textList = node.text ?? node.json;
  if (Array.isArray(textList) && textList.length > 0) {
    return tryJsonCandidate(textList[0]);
  }
  return tryJsonCandidate(textList);
}

function extractDefaultHistoryDecomposition(
  entry: Record<string, unknown>,
  outputNodeId?: string,
): unknown {
  const outputs = asRecord(entry.outputs);
  if (outputNodeId) {
    return outputNodeId in outputs
      ? extractNodeCandidate(outputs[outputNodeId])
      : undefined;
  }
  for (const nodeOutput of Object.values(outputs)) {
    const candidate = extractNodeCandidate(nodeOutput);
    if (candidate !== undefined) return candidate;
  }
  return undefined;
}

function validatePositiveRange(
  value: number | undefined,
  fallback: number,
  max: number,
  label: string,
): number {
  const resolved = value ?? fallback;
  if (!Number.isFinite(resolved) || resolved <= 0 || resolved > max) {
    throw new Error(`${label} 无效`);
  }
  return resolved;
}

function resolveWorkflowPayload(
  options: ComfyImageDecompositionPortOptions,
  request: ComfyImageDecompositionRequest,
): Record<string, unknown> {
  const payload = options.buildWorkflow
    ? options.buildWorkflow(request)
    : options.workflow;
  if (!payload || !Object.keys(payload).length) {
    throw new Error("ComfyUI 拆层工作流不能为空");
  }
  assertSafeWorkflowPayload(payload, MAX_COMFY_WORKFLOW_BYTES);
  return payload;
}

function assertStrictResultContract(
  candidate: unknown,
  request: ComfyImageDecompositionRequest,
): unknown {
  const parsed = comfyDecompositionResultSchema.parse(candidate);
  const { assetRef, width, height } = request.image;
  if (
    parsed.sourceImage.assetRef !== assetRef ||
    parsed.sourceImage.width !== width ||
    parsed.sourceImage.height !== height
  ) {
    throw new Error("IMAGE_DECOMPOSITION_SOURCE_MISMATCH");
  }
  if (parsed.editableText.length > request.parameters.maxTextLayers) {
    throw new Error("IMAGE_DECOMPOSITION_TEXT_LIMIT");
  }
  const layerIds = [
    parsed.background.id,
    parsed.subjectForeground.id,
    ...parsed.editableText.map((layer) => layer.id),
  ];
  if (new Set(layerIds).size !== layerIds.length) {
    throw new Error("DECOMPOSITION_DUPLICATE_LAYER_ID");
  }
  return candidate;
}

function readMatchingHistoryEntry(
  rawHistory: unknown,
  promptId: string,
  scopedClientId: string,
): Record<string, unknown> | undefined {
  const entry = asRecord(asRecord(rawHistory)[promptId]);
  if (!Object.keys(entry).length) return undefined;
  const prompt = entry.prompt;
  if (!Array.isArray(prompt)) return undefined;
  if (String(asRecord(prompt[3]).client_id ?? "") !== scopedClientId) {
    return undefined;
  }
  return entry;
}

export function createComfyImageDecompositionPort(
  options: ComfyImageDecompositionPortOptions,
): ComfyImageDecompositionPort {
  const portId = options.id?.trim() || DEFAULT_PORT_ID;
  const clientBase = options.clientId.trim();
  if (!clientBase) throw new Error("ComfyUI clientId 不能为空");
  if (!options.workflow && !options.buildWorkflow) {
    throw new Error("ComfyUI 拆层适配器必须提供显式 workflow 或 buildWorkflow");
  }
  const scopedClientId = `${clientBase}-decomp`;
  const pollIntervalMs = validatePositiveRange(
    options.pollIntervalMs,
    DEFAULT_POLL_INTERVAL_MS,
    60_000,
    "pollIntervalMs",
  );
  const timeoutMs = validatePositiveRange(
    options.timeoutMs,
    DEFAULT_TIMEOUT_MS,
    600_000,
    "timeoutMs",
  );

  return {
    id: portId,
    async decompose(
      rawRequest: ComfyImageDecompositionRequest,
      signal?: AbortSignal,
    ): Promise<unknown> {
      signal?.throwIfAborted();
      const request = comfyDecompositionRequestSchema.parse(rawRequest);
      const workflow = resolveWorkflowPayload(options, request);
      const submissionId =
        options.createSubmissionId?.() ?? crypto.randomUUID();

      const promptReply = await raceAbort(
        options.runtime.json("/prompt", {
          client_id: scopedClientId,
          prompt: workflow,
          extra_data: {
            kk_submission_id: submissionId,
            kk_task_kind: "image_decomposition",
          },
        }),
        signal,
      );
      signal?.throwIfAborted();
      const { prompt_id: promptId } = promptResponseSchema.parse(promptReply);

      const deadline = Date.now() + timeoutMs;
      while (true) {
        signal?.throwIfAborted();
        const rawHistory = await raceAbort(
          options.runtime.json(`/history/${promptId}`),
          signal,
        );
        signal?.throwIfAborted();
        const entry = readMatchingHistoryEntry(
          rawHistory,
          promptId,
          scopedClientId,
        );
        if (entry) {
          const status = asRecord(entry.status);
          if (status.status_str === "error") {
            throw new Error("ComfyUI 拆层工作流执行失败");
          }
          const candidate = options.parseHistoryOutput
            ? await options.parseHistoryOutput(entry, request)
            : extractDefaultHistoryDecomposition(entry, options.outputNodeId);
          if (candidate !== undefined) {
            return assertStrictResultContract(candidate, request);
          }
          if (
            status.completed === true ||
            Object.keys(asRecord(entry.outputs)).length > 0
          ) {
            throw new Error("ComfyUI 拆层输出缺失或格式无效");
          }
        }
        const remaining = deadline - Date.now();
        if (remaining <= 0) {
          throw new Error("ComfyUI 拆层工作流等待超时");
        }
        await sleepWithAbort(Math.min(pollIntervalMs, remaining), signal);
      }
    },
  };
}
