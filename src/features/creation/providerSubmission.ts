import { mediaConnectionBlockReason } from "../../integrations/generation/mediaSupport.ts";
import {
  isConnectionReady,
  type ProviderConnection,
} from "../../domain/providerConnections.ts";
import {
  protocolBindingMatches,
  providerNeedsKey,
  supportsProviderImages,
  type ProviderAuthMode,
  type ProviderProtocol,
} from "../../domain/providerProtocol.ts";
import { resolveImageModelCapabilities } from "../models/index.ts";
import { enabledModelsForConnection } from "../models/index.ts";
import { hasApiKey } from "./providerCredentials.ts";
import { assertImageCapabilityConnection } from "./imageCapabilitySubmission.ts";
import {
  readProviderConnections,
  releaseProviderLease,
  updateProviderConnection,
} from "./providerRegistry.ts";

import {
  twelveAiApiBase,
  twelveAiModelKind,
} from "../../integrations/generation/twelveAiTaskProtocol.ts";
import type { CreationTask } from "./model.ts";
import { isLocalProviderUrl } from "../../domain/providerUrl.ts";

export class ProviderSubmissionError extends Error {}

export class ProviderSubmissionCooldownError extends ProviderSubmissionError {
  readonly cooldownUntil: number;

  constructor(cooldownUntil: number) {
    super("连接仍在冷却，未发送本次请求。");
    this.cooldownUntil = cooldownUntil;
  }
}

export function assertSynchronousProviderSubmission(
  baseUrl: string | undefined,
  model: string | undefined,
): void {
  if (twelveAiApiBase(baseUrl) && model && twelveAiModelKind(model))
    throw new ProviderSubmissionError(
      "12AI 异步生成尚未接入持久受理回执，当前已禁用提交；请先接入宿主持久回执后再试。",
    );
}
export function taskProviderOptions(task: CreationTask) {
  return {
    baseUrl: task.providerBaseUrl,
    credentialRef: task.providerCredentialRef,
    protocol: task.providerProtocol,
    authMode: task.providerAuthMode,
  };
}
export function taskSubmissionBinding(task: CreationTask): SubmissionBinding {
  return {
    imageCapability: task.imageCapability,
    capabilityOutputIndices: task.retryOutputIndices,
    ...taskProviderOptions(task),
    id: task.providerConnectionId,
    referenceCount: task.attachments.length,
    kind: task.kind,
    model: task.model,
    outputCount: task.requestedOutputs,
    operation: task.imageEdit?.nativeMask ? "inpaint" : undefined,
    localEdit: Boolean(task.imageEdit),
  };
}
export interface SubmissionBinding {
  capabilityOutputIndices?: number[];
  imageCapability?: import("../../../packages/creation-contracts/index.ts").ImageCapabilitySpec;
  operation?: "generate" | "edit" | "inpaint";
  localEdit?: boolean;
  localText?: true;
  id?: string;
  baseUrl?: string;
  credentialRef?: string;
  protocol?: ProviderProtocol;
  authMode?: ProviderAuthMode;
  referenceCount: number;
  kind?: "image" | "text" | "video" | "audio";
  model?: string;
  outputCount?: number;
}
interface SubmissionOptions {
  explicitRetry?: boolean;
  ownSlot?: boolean;
  skipCapacity?: boolean;
  requestedSlots?: number;
}
interface BrowserLockSnapshot {
  held?: Array<{ name?: string | null }>;
}
interface BrowserLocks {
  request<T>(
    name: string,
    options: { mode: "exclusive" },
    callback: () => T | PromiseLike<T>,
  ): Promise<T>;
  query(): Promise<BrowserLockSnapshot>;
}
export interface ProviderSubmissionReservation {
  slots?: number;
  connection: ProviderConnection;
  assertCurrent: () => ProviderConnection;
  healthUnchanged: () => boolean;
  release: () => void | Promise<void>;
}
const endpoint = (value: string | undefined) => value?.replace(/\/$/, "");
// All connections share one registry record, so its lease writes use one mutex.
const REGISTRY_LOCK = "kk-studio:provider-registry-leases";
const leasePrefix = (id: string) =>
  `kk-studio:provider-slot:${encodeURIComponent(id)}:`;
function locksOrThrow(): BrowserLocks {
  if (
    typeof navigator === "undefined" ||
    !navigator.locks?.request ||
    !navigator.locks?.query
  )
    throw new ProviderSubmissionError(
      "当前浏览器不支持安全的连接租约协调，本次未提交；请更新浏览器后重试。",
    );
  return navigator.locks as unknown as BrowserLocks;
}

function assertBindingIdentity(
  connection: ProviderConnection,
  binding: SubmissionBinding,
  selectedModelKind?: string,
): void {
  if (
    endpoint(connection.baseUrl) !== endpoint(binding.baseUrl) ||
    connection.credentialRef !== binding.credentialRef ||
    !protocolBindingMatches(
      { ...connection, baseUrl: connection.baseUrl ?? "" },
      { ...binding, baseUrl: binding.baseUrl ?? "" },
    ) ||
    (binding.kind === "text" &&
      connection.model !== binding.model &&
      selectedModelKind !== "text")
  )
    throw new ProviderSubmissionError(
      "绑定连接的地址、协议、认证或凭据身份已变化，请重新确认连接后创建任务。",
    );
}

function assertBoundProvider(
  connection: ProviderConnection,
  binding: SubmissionBinding,
): asserts connection is ProviderConnection & { baseUrl: string } {
  const valid = binding.localText
    ? binding.kind === "text" &&
      connection.authMode === "none" &&
      !connection.credentialRef &&
      isLocalProviderUrl(connection.baseUrl ?? "")
    : connection.kind === "user_byok" && Boolean(connection.credentialRef);
  if (!connection.baseUrl || !valid)
    throw new ProviderSubmissionError(
      binding.localText
        ? "团队文本代理需要本机免密连接。"
        : "此入口只支持已配置凭据的 BYOK 连接。",
    );
}

/** Ordinary generation requires BYOK. The team worker can bind an explicit loopback text route. */
export function assertSubmissionConnection(
  binding: SubmissionBinding,
  options: SubmissionOptions = {},
): ProviderConnection {
  const matches = readProviderConnections().filter(
    (item) => item.id === binding.id,
  );
  if (matches.length !== 1)
    throw new ProviderSubmissionError(
      "原绑定连接已移除、未登记或身份重复，请重新确认后创建任务；当前内容已保留。",
    );
  const connection = matches[0];
  if (binding.imageCapability)
    return assertImageCapabilityConnection(connection, binding, options);
  assertBoundProvider(connection, binding);
  const modelId = binding.model ?? connection.model;
  const selectedModel = enabledModelsForConnection(connection).find(
    (model) => model.id === modelId,
  );
  if (modelId && !selectedModel)
    throw new ProviderSubmissionError(
      "当前连接没有启用此模型，请在模型设置中启用或重新选择。",
    );
  const isImage = (binding.kind ?? "image") === "image";
  const imageCapabilities = resolveImageModelCapabilities(
    connection,
    binding.model ?? connection.model ?? "",
  );
  assertBindingIdentity(connection, binding, selectedModel?.kind);
  if (binding.kind === "video" || binding.kind === "audio") {
    const reason = mediaConnectionBlockReason(
      connection,
      binding.model ?? connection.model ?? "",
      binding.kind,
    );
    if (reason) throw new ProviderSubmissionError(reason);
  } else
    assertSynchronousProviderSubmission(
      connection.baseUrl,
      binding.model ?? connection.model,
    );
  assertSubmissionHealth(connection, options);
  const activeJobs = Math.max(
    0,
    (connection.activeJobs ?? 0) - (options.ownSlot ? 1 : 0),
  );
  if (!options.skipCapacity && activeJobs >= connection.concurrencyLimit)
    throw new ProviderSubmissionError(
      "连接并发已满，请等待当前任务结束后重试。",
    );
  if (
    (isImage &&
      (!supportsProviderImages(connection) ||
        !providerNeedsKey({ ...connection, baseUrl: connection.baseUrl }))) ||
    !(selectedModel && selectedModel.kind !== "unknown"
      ? selectedModel.kind === (binding.kind ?? "image")
      : connection.capabilities.modalities.includes(binding.kind ?? "image")) ||
    (binding.kind === "text" && binding.referenceCount !== 0) ||
    (isImage
      ? imageCapabilities.operations[
          binding.operation ?? (binding.referenceCount ? "edit" : "generate")
        ] === "unsupported" ||
        (binding.localEdit &&
          imageCapabilities.operations[binding.operation ?? "edit"] !==
            "supported") ||
        (imageCapabilities.maxReferences !== undefined &&
          binding.referenceCount > imageCapabilities.maxReferences)
      : !connection.capabilities.operations.includes("generate"))
  )
    throw new ProviderSubmissionError(
      "连接不支持本次操作、模型或参考图数量，请选择支持的连接。",
    );
  if (
    binding.outputCount !== undefined &&
    (!Number.isInteger(binding.outputCount) ||
      binding.outputCount < 1 ||
      binding.outputCount > 64 ||
      (isImage &&
        imageCapabilities.maxGenerationCount !== undefined &&
        binding.outputCount > imageCapabilities.maxGenerationCount))
  )
    throw new ProviderSubmissionError(
      isImage && imageCapabilities.maxGenerationCount !== undefined
        ? `当前模型一次任务最多生成 ${imageCapabilities.maxGenerationCount} 张图片，请重新选择生成数量。`
        : "生成数量必须为 1 至 64 的整数。",
    );
  return connection;
}

/** Credentials can await a vault; always re-read the binding afterward. */
export async function selectSubmissionConnection(
  referenceCount: number,
  kind: "image" | "text" = "image",
  model?: string,
  outputCount?: number,
  editOptions: Pick<SubmissionBinding, "operation" | "localEdit"> = {},
): Promise<ProviderConnection> {
  const candidates = readProviderConnections().sort(
    (a, b) =>
      (a.activeJobs ?? 0) / a.concurrencyLimit -
      (b.activeJobs ?? 0) / b.concurrencyLimit,
  );
  let reason = "没有可用的模型连接；请配置连接后重试，当前草稿已保留。";
  for (const candidate of candidates) {
    const binding = {
      id: candidate.id,
      baseUrl: candidate.baseUrl,
      credentialRef: candidate.credentialRef,
      protocol: candidate.protocol,
      authMode: candidate.authMode,
      referenceCount,
      kind,
      model,
      outputCount,
      ...editOptions,
    };
    try {
      assertSubmissionConnection(binding);
      if (
        providerNeedsKey({ ...candidate, baseUrl: candidate.baseUrl! }) &&
        !(await hasApiKey(candidate.baseUrl!, candidate.credentialRef))
      )
        continue;
      return assertSubmissionConnection(binding);
    } catch (error) {
      if (error instanceof ProviderSubmissionError) reason = error.message;
    }
  }
  throw new ProviderSubmissionError(reason);
}

/** Compatibility helper for non-UI callers; the UI uses the coordinated API below. */
export function reserveProviderSubmission(
  binding: SubmissionBinding,
  options: SubmissionOptions = {},
): ProviderSubmissionReservation {
  const connection = assertSubmissionConnection(binding, options);
  const leaseId =
    globalThis.crypto?.randomUUID?.() ?? `lease-${Date.now()}-${Math.random()}`;
  updateProviderConnection(connection.id, (item) => ({
    ...item,
    activeJobs: (item.activeJobs ?? 0) + 1,
    activeLeaseIds: [...(item.activeLeaseIds ?? []), leaseId],
  }));
  const persisted = readProviderConnections().find(
    (item) => item.id === connection.id,
  );
  if (!persisted?.activeLeaseIds?.includes(leaseId))
    throw new ProviderSubmissionError(
      "无法保存连接占用状态，本次未提交，请检查浏览器存储权限。",
    );
  let released = false;
  const assertCurrent = () => {
    const current = assertSubmissionConnection(binding, {
      ...options,
      skipCapacity: true,
    });
    if (released || !current.activeLeaseIds?.includes(leaseId))
      throw new ProviderSubmissionError(
        "当前连接占用已失效，剩余输出未提交，请重新确认连接。",
      );
    return current;
  };
  return {
    connection,
    assertCurrent,
    healthUnchanged: () => {
      try {
        const current = assertCurrent();
        return (
          current.state === connection.state &&
          current.cooldownUntil === connection.cooldownUntil &&
          current.lastHealthCheckAt === connection.lastHealthCheckAt &&
          current.healthRevision === connection.healthRevision
        );
      } catch {
        return false;
      }
    },
    release: () => {
      if (!released) {
        released = true;
        releaseProviderLease(connection.id, leaseId);
      }
    },
  };
}

/** Holds a real browser lock until release or document termination, never a TTL. */
export async function reserveProviderSubmissionAsync(
  binding: SubmissionBinding,
  options: SubmissionOptions = {},
): Promise<ProviderSubmissionReservation> {
  const locks = locksOrThrow();
  return locks.request(REGISTRY_LOCK, { mode: "exclusive" }, async () => {
    const initial = assertSubmissionConnection(binding, {
      ...options,
      skipCapacity: true,
    });
    const prefix = leasePrefix(initial.id);
    const snapshot = await locks.query();
    const activeLeaseIds = (snapshot.held ?? []).flatMap((lock) =>
      lock.name?.startsWith(prefix) ? [lock.name.slice(prefix.length)] : [],
    );
    const connection = assertSubmissionConnection(binding, {
      ...options,
      skipCapacity: true,
    });
    // A legacy record without lease IDs cannot be proven orphaned. Keep its
    // occupied count conservatively; records with IDs are reconciled from live
    // Web Locks and therefore can be safely reclaimed after a crash.
    const legacyActiveJobs =
      (connection.activeLeaseIds?.length ?? 0) === 0
        ? (connection.activeJobs ?? 0)
        : 0;
    const occupied = Math.max(activeLeaseIds.length, legacyActiveJobs);
    if (occupied >= connection.concurrencyLimit)
      throw new ProviderSubmissionError(
        "连接并发已满，请等待当前任务结束后重试。",
      );
    const slots = Math.min(
      options.requestedSlots ?? 1,
      connection.concurrencyLimit - occupied,
    );
    let endHold!: () => void;
    const hold = new Promise<void>((resolve) => {
      endHold = resolve;
    });
    const leaseIds = Array.from({ length: slots }, () => crypto.randomUUID());
    const acquired = leaseIds.map((leaseId) => {
      let ready!: () => void;
      let failed!: (reason: unknown) => void;
      const readyPromise = new Promise<void>((resolve, reject) => {
        ready = resolve;
        failed = reject;
      });
      const finished = locks.request(
        prefix + leaseId,
        { mode: "exclusive" },
        async () => {
          ready();
          await hold;
        },
      );
      void finished.catch(failed);
      return { readyPromise, finished };
    });
    try {
      await Promise.all(acquired.map((lease) => lease.readyPromise));
      // Reconcile orphaned legacy/crashed-tab metadata from the browser's live locks.
      updateProviderConnection(connection.id, (item) => ({
        ...item,
        activeJobs: occupied + slots,
        activeLeaseIds: [...activeLeaseIds, ...leaseIds],
      }));
      const persisted = readProviderConnections().find(
        (item) => item.id === connection.id,
      );
      if (!leaseIds.every((id) => persisted?.activeLeaseIds?.includes(id)))
        throw new ProviderSubmissionError(
          "无法保存连接占用状态，本次未提交，请检查浏览器存储权限。",
        );
      assertSubmissionConnection(binding, { ...options, skipCapacity: true });
    } catch (error) {
      try {
        for (const id of leaseIds) releaseProviderLease(connection.id, id);
      } finally {
        endHold();
        await Promise.allSettled(acquired.map((lease) => lease.finished));
      }
      throw error;
    }
    let released = false;
    let releasePromise: Promise<void> | undefined;
    const assertCurrent = () => {
      const current = assertSubmissionConnection(binding, {
        ...options,
        skipCapacity: true,
      });
      if (
        released ||
        !leaseIds.every((id) => current.activeLeaseIds?.includes(id))
      )
        throw new ProviderSubmissionError(
          "当前连接占用已失效，剩余输出未提交，请重新确认连接。",
        );
      return current;
    };
    return {
      connection,
      slots,
      assertCurrent,
      healthUnchanged: () => {
        try {
          const current = assertCurrent();
          return (
            current.state === connection.state &&
            current.cooldownUntil === connection.cooldownUntil &&
            current.lastHealthCheckAt === connection.lastHealthCheckAt &&
            current.healthRevision === connection.healthRevision
          );
        } catch {
          return false;
        }
      },
      release: () => {
        releasePromise ??= locks.request(
          REGISTRY_LOCK,
          { mode: "exclusive" },
          async () => {
            released = true;
            try {
              for (const id of leaseIds)
                releaseProviderLease(connection.id, id);
            } finally {
              endHold();
              await Promise.all(acquired.map((lease) => lease.finished));
            }
          },
        );
        return releasePromise;
      },
    };
  });
}

function assertSubmissionHealth(
  connection: ProviderConnection,
  options: SubmissionOptions,
): void {
  const health =
    options.explicitRetry && connection.state === "degraded"
      ? { ...connection, state: "active" as const }
      : connection;
  const now = Date.now();
  if (!isConnectionReady(health, now)) {
    const deadline = health.cooldownUntil;
    if (
      health.state === "cooldown" &&
      deadline !== undefined &&
      Number.isFinite(deadline) &&
      deadline > now
    )
      throw new ProviderSubmissionCooldownError(deadline);
    const reason =
      connection.state === "quarantined"
        ? "连接已隔离，请核对密钥与项目权限后重新配置。"
        : connection.state === "disabled"
          ? "连接已禁用。"
          : connection.state === "degraded"
            ? "连接暂不可用，请在原任务中显式重试，或检查连接。"
            : "连接仍在冷却，请等待冷却结束后重试。";
    throw new ProviderSubmissionError(reason);
  }
}
