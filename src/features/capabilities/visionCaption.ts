import {
  capabilityManifestSchema,
  containsCredentialText,
} from "../../../packages/creation-contracts/index.ts";
import type { CapabilityExecutor } from "./capabilityRegistry.ts";

export interface VisionCaptionInput {
  imageNodeId?: string;
  attachmentId?: string;
  imageUrl?: string;
  prompt?: string;
  title?: string;
  description?: string;
}

export type VisionCaptionAdapterKey = "codex" | "qwen-vl" | "provider-api";
/** Adapter keys whose real multimodal chain is supplied by the host. */
export type InjectedVisionKey = VisionCaptionAdapterKey;

export type VisionCaptionAdapter = (
  input: VisionCaptionInput,
) => Promise<string | undefined>;

/**
 * Cancellation context handed to every host multimodal chain.
 * The concrete chain (e.g. a fetch/sidecar call) must honor `signal` so a
 * timeout or caller cancellation can stop in-flight work.
 */
export interface VisionMultimodalContext {
  signal: AbortSignal;
}

/**
 * Real multimodal execution chain injected by the host.
 *
 * The capabilities slice cannot import ai-gateway or a local sidecar (R5), so
 * the desktop/web host wires the concrete vision model (Qwen-VL sidecar or a
 * cloud multimodal provider) through this function. Returning an empty string
 * or undefined means the chain could not produce a caption and the caller must
 * degrade; throwing is treated as an execution error, never a fake success.
 * The second argument carries the abort signal used for timeout/cancellation.
 */
export type VisionMultimodalExecutor = (
  input: VisionCaptionInput,
  ctx: VisionMultimodalContext,
) => Promise<string | undefined>;

const neverAbortedSignal = new AbortController().signal;

const injectedExecutors: Partial<
  Record<InjectedVisionKey, VisionMultimodalExecutor>
> = {};

/** Wire a real multimodal execution chain for this adapter. */
export function registerVisionCaptionExecutor(
  key: InjectedVisionKey,
  executor: VisionMultimodalExecutor,
): void {
  if (typeof executor !== "function")
    throw new Error("vision caption executor must be a function");
  injectedExecutors[key] = executor;
}

/** Remove injected chains; used by host reconfiguration and tests. */
export function resetVisionCaptionExecutors(): void {
  delete injectedExecutors.codex;
  delete injectedExecutors["qwen-vl"];
  delete injectedExecutors["provider-api"];
}

/**
 * All adapters use host-injected vision. Metadata never supplies a caption.
 */
export const visionCaptionAdapters: Record<
  VisionCaptionAdapterKey,
  VisionCaptionAdapter
> = {
  codex: async (input) =>
    injectedExecutors.codex?.(input, { signal: neverAbortedSignal }),
  "qwen-vl": async (input) =>
    injectedExecutors["qwen-vl"]?.(input, { signal: neverAbortedSignal }),
  "provider-api": async (input) =>
    injectedExecutors["provider-api"]?.(input, { signal: neverAbortedSignal }),
};

export type VisionCaptionFallbackReason =
  "not-configured" | "empty-result" | "execution-error" | "timeout";

/** Bounds a host multimodal call so a permanently pending chain cannot block dispatch. */
export const DEFAULT_VISION_CAPTION_TIMEOUT_MS = 15000;

/** Dispatch controls for timeout and external cancellation. */
export interface VisionCaptionDispatchOptions {
  /** Per-call timeout in milliseconds; defaults to DEFAULT_VISION_CAPTION_TIMEOUT_MS. */
  timeoutMs?: number;
  /** Optional caller cancellation; an aborted external signal is propagated, not swallowed. */
  signal?: AbortSignal;
}

export interface VisionCaptionDispatchResult {
  text: string;
  source: VisionCaptionAdapterKey;
  /** True when the chosen route did not produce a verified caption. */
  fellBack: boolean;
  fallbackReason?: VisionCaptionFallbackReason;
  fallbackDetail?: string;
}

function describeError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  return containsCredentialText(message)
    ? "adapter error"
    : message.trim().slice(0, 200) || "unknown error";
}

/**
 * Resolve a caption for the preferred adapter.
 *
 * A failed route returns an empty result and a reason. The host can request
 * confirmation for another real connection.
 */
export async function dispatchVisionCaption(
  input: VisionCaptionInput,
  preferredKey: VisionCaptionAdapterKey = "codex",
  overrides?: Partial<Record<InjectedVisionKey, VisionMultimodalExecutor>>,
  options: VisionCaptionDispatchOptions = {},
): Promise<VisionCaptionDispatchResult> {
  const externalSignal = options.signal;
  externalSignal?.throwIfAborted();
  const unavailable = (
    fallbackReason: VisionCaptionFallbackReason,
    fallbackDetail?: string,
  ): VisionCaptionDispatchResult => ({
    text: "",
    source: preferredKey,
    fellBack: true,
    fallbackReason,
    fallbackDetail,
  });

  const executor = overrides?.[preferredKey] ?? injectedExecutors[preferredKey];
  if (!executor) return unavailable("not-configured");

  const timeoutMs = options.timeoutMs ?? DEFAULT_VISION_CAPTION_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () =>
    controller.abort(
      externalSignal?.reason ?? new Error("vision-caption-aborted"),
    );
  if (externalSignal) {
    if (externalSignal.aborted) onExternalAbort();
    else
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new Error("vision-caption-timeout"));
    }, timeoutMs);
  }

  let onAbort: () => void = () => {};
  const cancelled = new Promise<never>((_resolve, reject) => {
    onAbort = () => reject(controller.signal.reason);
    controller.signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    const invocation = Promise.resolve().then(() => {
      controller.signal.throwIfAborted();
      return executor(input, { signal: controller.signal });
    });
    const result = await Promise.race([invocation, cancelled]);
    controller.signal.throwIfAborted();
    const text = result?.trim();
    if (text) return { text, source: preferredKey, fellBack: false };
    return unavailable("empty-result");
  } catch (err) {
    // A caller-initiated abort is propagated rather than silently replaced.
    if (externalSignal?.aborted) externalSignal.throwIfAborted();
    return unavailable(
      timedOut ? "timeout" : "execution-error",
      describeError(err),
    );
  } finally {
    if (timer) clearTimeout(timer);
    controller.signal.removeEventListener("abort", onAbort);
    if (externalSignal)
      externalSignal.removeEventListener("abort", onExternalAbort);
  }
}

/**
 * Execute the visual reverse-prompt flow through the chosen real adapter.
 */
export async function captionImage(
  input: VisionCaptionInput,
  adapterKey: VisionCaptionAdapterKey = "codex",
  overrides?: Partial<Record<InjectedVisionKey, VisionMultimodalExecutor>>,
  options?: VisionCaptionDispatchOptions,
): Promise<string> {
  const result = await dispatchVisionCaption(
    input,
    adapterKey,
    overrides,
    options,
  );
  if (result.fellBack) throw new Error(fallbackMessage(result));
  return result.text;
}

export const visionCaptionCapabilityManifest = capabilityManifestSchema.parse({
  id: "vision.caption",
  enabled: true,
  version: "1.0.0",
  title: "反推提示词",
  kind: "builtin",
  input: "vision.caption.task-reference",
  output: "creation.task-id",
  requires: {
    permissions: ["canvas:read", "asset:read"],
    modelTraits: [],
    resources: [],
  },
  adapters: [
    {
      id: "vision.caption/codex",
      kind: "provider-api",
      priority: 10,
      compat: "^1.5.0",
    },
    {
      id: "vision.caption/qwen-vl",
      kind: "comfyui",
      priority: 5,
      compat: "^1.5.0",
    },
    {
      id: "vision.caption/provider-api",
      kind: "provider-api",
      priority: 0,
      compat: "^1.5.0",
    },
  ],
  task: { progress: false, cancellable: true, resumable: false },
  lineage: { inputRoles: ["base"], relation: "derivedFrom" },
  uses: [],
  platforms: ["desktop", "web"],
  degrade: "仅使用宿主已接通的视觉连接。未配置或请求失败时提示原因，保留原图。",
  card: "docs/features/feat-045-reverse-prompt-flow.md",
});

function adapterKeyFromId(adapterId: string): VisionCaptionAdapterKey {
  if (adapterId.endsWith("/qwen-vl")) return "qwen-vl";
  if (adapterId.endsWith("/provider-api")) return "provider-api";
  return "codex";
}

function fallbackMessage(result: VisionCaptionDispatchResult): string {
  switch (result.fallbackReason) {
    case "timeout":
      return "视觉连接请求超时，请重试。";
    case "empty-result":
      return "视觉连接未返回图像描述。";
    case "execution-error":
      return "视觉连接请求失败，请检查模型接入。";
    case "not-configured":
    default:
      return "视觉连接未配置，请先连接能看图的模型。";
  }
}

export const executeVisionCaptionCapability: CapabilityExecutor = async (
  input,
  context,
  adapter,
) => {
  const data = (
    input && typeof input === "object" ? input : {}
  ) as VisionCaptionInput;
  const result = await dispatchVisionCaption(
    data,
    adapterKeyFromId(adapter.id),
    undefined,
    { signal: context.signal },
  );
  if (result.fellBack) {
    const reason = fallbackMessage(result);
    context.onFallback?.({
      from: adapter.id,
      to: "unavailable",
      reason,
    });
    throw new Error(reason);
  }
  return result.text;
};
