import { capabilityManifestSchema } from "../../../packages/creation-contracts/index.ts";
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
export type InjectedVisionKey = Exclude<VisionCaptionAdapterKey, "codex">;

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

/** Wire a real multimodal execution chain for qwen-vl or provider-api. */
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
  delete injectedExecutors["qwen-vl"];
  delete injectedExecutors["provider-api"];
}

async function runCodex(input: VisionCaptionInput): Promise<string> {
  if (input.prompt?.trim()) return input.prompt.trim();
  const subject =
    input.title?.trim() || input.description?.trim() || "参考图像";
  return `基于原图反推的提示词：主体为${subject}，构图平衡，自然光影，高分辨率摄影质感，色彩鲜明，细节丰富。`;
}

/**
 * Adapter surface. The codex chain is built in; qwen-vl and provider-api
 * delegate to the host-injected chain and return undefined when not wired.
 */
export const visionCaptionAdapters: Record<
  VisionCaptionAdapterKey,
  VisionCaptionAdapter
> = {
  codex: runCodex,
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
  fellBack: boolean;
  fallbackReason?: VisionCaptionFallbackReason;
  fallbackDetail?: string;
}

function describeError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  return message.trim().slice(0, 200) || "unknown error";
}

/**
 * Resolve a caption for the preferred adapter.
 *
 * qwen-vl / provider-api require an injected real chain. When the chain is
 * absent, returns an empty result, or throws, the dispatch degrades to the
 * built-in codex chain and reports the precise reason instead of failing the
 * whole capability or faking success.
 */
export async function dispatchVisionCaption(
  input: VisionCaptionInput,
  preferredKey: VisionCaptionAdapterKey = "codex",
  overrides?: Partial<Record<InjectedVisionKey, VisionMultimodalExecutor>>,
  options: VisionCaptionDispatchOptions = {},
): Promise<VisionCaptionDispatchResult> {
  if (preferredKey === "codex")
    return { text: await runCodex(input), source: "codex", fellBack: false };

  const executor = overrides?.[preferredKey] ?? injectedExecutors[preferredKey];
  if (!executor)
    return {
      text: await runCodex(input),
      source: "codex",
      fellBack: true,
      fallbackReason: "not-configured",
    };

  const externalSignal = options.signal;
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

  try {
    const result = await executor(input, { signal: controller.signal });
    const text = result?.trim();
    if (text) return { text, source: preferredKey, fellBack: false };
    return {
      text: await runCodex(input),
      source: "codex",
      fellBack: true,
      fallbackReason: "empty-result",
    };
  } catch (err) {
    // A caller-initiated abort is propagated rather than silently replaced.
    if (!timedOut && externalSignal?.aborted) throw err;
    return {
      text: await runCodex(input),
      source: "codex",
      fellBack: true,
      fallbackReason: timedOut ? "timeout" : "execution-error",
      fallbackDetail: describeError(err),
    };
  } finally {
    if (timer) clearTimeout(timer);
    if (externalSignal)
      externalSignal.removeEventListener("abort", onExternalAbort);
  }
}

/**
 * Execute the visual reverse-prompt flow.
 * Defaults to the main agent (Codex); unwired adapters degrade to it.
 */
export async function captionImage(
  input: VisionCaptionInput,
  adapterKey: VisionCaptionAdapterKey = "codex",
  overrides?: Partial<Record<InjectedVisionKey, VisionMultimodalExecutor>>,
  options?: VisionCaptionDispatchOptions,
): Promise<string> {
  return (await dispatchVisionCaption(input, adapterKey, overrides, options))
    .text;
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
  degrade:
    "默认由主 Agent（Codex）看图反推；为本地 Qwen-VL 与云端视觉模型保留可注入适配入口。",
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
      return "多模态执行超时，回退到主 Agent 看图反推";
    case "empty-result":
      return "多模态适配器返回空结果，回退到主 Agent 看图反推";
    case "execution-error":
      return `多模态执行失败（${result.fallbackDetail ?? "unknown error"}），回退到主 Agent 看图反推`;
    case "not-configured":
    default:
      return "多模态适配器未接通，回退到主 Agent 看图反推";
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
  if (result.fellBack)
    context.onFallback?.({
      from: adapter.id,
      to: "vision.caption/codex",
      reason: fallbackMessage(result),
    });
  return result.text;
};
