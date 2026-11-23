import {
  canStartQueueItem,
  nextBatchStatus,
  retryDelayMs,
  type GenerationQueueItem,
  type QueueConnectionHealth,
} from "./generationQueue.ts";

export type BatchQualityTier = "draft" | "final";

/**
 * Local-only queue item. The extra fields never enter creation-contracts; they
 * carry the quality tier and optional grid lineage for batch scheduling.
 */
export interface BatchQueueItem extends GenerationQueueItem {
  qualityTier: BatchQualityTier;
  derivedFromAssetId?: string;
  gridIndex?: number;
}

/** One generation spec submitted up front; each becomes a real queued item. */
export interface BatchGenerationSpec {
  id?: string;
  requestedOutputs: number;
  qualityTier?: BatchQualityTier;
  derivedFromAssetId?: string;
  gridIndex?: number;
}

export interface BatchQueueSummary {
  total: number;
  queued: number;
  running: number;
  succeeded: number;
  partial: number;
  failed: number;
  cancelled: number;
  /** Real completed/requested output ratio; never a time-based estimate. */
  progressRatio: number;
  /** Every spec was enqueued up front rather than lazily on a timer. */
  isAllSubmitted: true;
}

/** Mutable holder shared by workers so one 429 fans out to the whole pool. */
export interface BatchCooldownSignal {
  cooldownUntil?: number;
}

export interface BatchWorkerContext {
  signal: AbortSignal;
  attempt: number;
  now: number;
}

export interface BatchWorkerOutcome {
  completedOutputs: number;
  settled?: boolean;
}

export interface RunBatchQueueOptions {
  concurrency: number;
  worker: (
    item: BatchQueueItem,
    context: BatchWorkerContext,
  ) => Promise<BatchWorkerOutcome>;
  maxAttempts?: number;
  signal?: AbortSignal;
  cooldownSignal?: BatchCooldownSignal;
  now?: () => number;
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
}

interface WorkerErrorShape {
  status?: number;
  httpStatus?: number;
  failureClass?: string;
  retryable?: boolean;
  retryAfterSeconds?: number;
}

const MIN_CONCURRENCY = 1;
const MAX_CONCURRENCY = 4;
const DEFAULT_MAX_ATTEMPTS = 3;

export function createBatchCooldownSignal(): BatchCooldownSignal {
  return {};
}

/** Hard clamp: the batch pool never runs fewer than 1 or more than 4 workers. */
export function clampConcurrency(concurrency: number): number {
  if (!Number.isFinite(concurrency)) return MIN_CONCURRENCY;
  return Math.min(
    MAX_CONCURRENCY,
    Math.max(MIN_CONCURRENCY, Math.floor(concurrency)),
  );
}

export function isRateLimitError(error: unknown): boolean {
  const candidate = error as WorkerErrorShape | null;
  if (!candidate || typeof candidate !== "object") return false;
  return (
    candidate.status === 429 ||
    candidate.httpStatus === 429 ||
    candidate.failureClass === "rate_limited"
  );
}

export function isRetryableWorkerError(error: unknown): boolean {
  const candidate = error as WorkerErrorShape | null;
  if (isRateLimitError(error)) return candidate?.retryable !== false;
  return candidate?.retryable === true;
}

function retryAfterSecondsOf(error: unknown): number | undefined {
  const value = (error as WorkerErrorShape | null)?.retryAfterSeconds;
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function waitForBatchDelay(
  ms: number,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason ?? new Error("The operation was aborted"));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason ?? new Error("The operation was aborted"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Enqueues every spec at once as a real `queued` item. No placeholder is
 * promoted lazily later; the returned array already has length N.
 */
export function buildBatchQueueItems(
  batchId: string,
  specs: readonly BatchGenerationSpec[],
  now: number = Date.now(),
): BatchQueueItem[] {
  return specs.map((spec, index) => {
    const requestedOutputs = Math.floor(spec.requestedOutputs);
    if (!Number.isInteger(requestedOutputs) || requestedOutputs <= 0)
      throw new Error(
        `spec #${index} requestedOutputs must be a positive integer`,
      );
    if (
      spec.qualityTier !== undefined &&
      spec.qualityTier !== "draft" &&
      spec.qualityTier !== "final"
    )
      throw new Error(`spec #${index} qualityTier must be draft or final`);

    const identity =
      spec.id ??
      (spec.gridIndex !== undefined
        ? `grid-${spec.gridIndex}`
        : `idx-${index}`);
    const item: BatchQueueItem = {
      id: `${batchId}:item:${index}`,
      batchId,
      requestedOutputs,
      completedOutputs: 0,
      status: "queued",
      idempotencyKey: `batch:${batchId}:${identity}`,
      createdAt: now,
      updatedAt: now,
      qualityTier: spec.qualityTier ?? "draft",
      ...(spec.gridIndex !== undefined ? { gridIndex: spec.gridIndex } : {}),
      ...(spec.derivedFromAssetId
        ? { derivedFromAssetId: spec.derivedFromAssetId }
        : {}),
    };
    return item;
  });
}

/** Counts only real statuses and derives progress from real completed outputs. */
export function summarizeBatchQueue(
  items: readonly BatchQueueItem[],
): BatchQueueSummary {
  const summary: BatchQueueSummary = {
    total: items.length,
    queued: 0,
    running: 0,
    succeeded: 0,
    partial: 0,
    failed: 0,
    cancelled: 0,
    progressRatio: 0,
    isAllSubmitted: true,
  };
  let requested = 0;
  let completed = 0;
  for (const item of items) {
    requested += item.requestedOutputs;
    completed += Math.min(item.completedOutputs, item.requestedOutputs);
    switch (item.status) {
      case "queued":
        summary.queued += 1;
        break;
      case "running":
        summary.running += 1;
        break;
      case "succeeded":
        summary.succeeded += 1;
        break;
      case "partial":
        summary.partial += 1;
        break;
      case "failed":
        summary.failed += 1;
        break;
      case "cancelled":
        summary.cancelled += 1;
        break;
      default:
        break;
    }
  }
  summary.progressRatio =
    requested > 0 ? Math.min(1, completed / requested) : 0;
  return summary;
}

export async function runBoundedBatchQueue(
  items: readonly BatchQueueItem[],
  options: RunBatchQueueOptions,
): Promise<BatchQueueItem[]> {
  const limit = clampConcurrency(options.concurrency);
  const nowFn = options.now ?? (() => Date.now());
  const sleep = options.sleep ?? waitForBatchDelay;
  const signal = options.signal ?? new AbortController().signal;
  const maxAttempts = Math.max(
    1,
    Math.floor(options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS),
  );
  const cooldown = options.cooldownSignal ?? createBatchCooldownSignal();

  const health: QueueConnectionHealth = {
    state: "active",
    activeJobs: 0,
    concurrencyLimit: limit,
  };

  let cursor = 0;
  const claimNext = (): BatchQueueItem | null => {
    while (cursor < items.length) {
      const item = items[cursor]!;
      cursor += 1;
      if (item.status === "queued") return item;
    }
    return null;
  };

  const cancelQueued = (): void => {
    for (const item of items) {
      if (item.status === "queued") {
        item.status = "cancelled";
        item.updatedAt = nowFn();
      }
    }
  };
  if (signal.aborted) cancelQueued();
  else signal.addEventListener("abort", cancelQueued, { once: true });

  const finalizeCancelled = (item: BatchQueueItem): void => {
    const reason = signal.reason;
    item.error = item.error ?? (reason ? errorMessageOf(reason) : "cancelled");
    item.status =
      item.completedOutputs > 0
        ? nextBatchStatus(item.requestedOutputs, item.completedOutputs, true)
        : "cancelled";
    item.updatedAt = nowFn();
  };

  const waitForCooldown = async (): Promise<boolean> => {
    try {
      await sleep((cooldown.cooldownUntil ?? 0) - nowFn(), signal);
      return true;
    } catch {
      return false;
    }
  };

  const processItem = async (item: BatchQueueItem): Promise<void> => {
    let attempt = 0;
    while (attempt < maxAttempts) {
      if (signal.aborted) {
        finalizeCancelled(item);
        return;
      }
      if ((cooldown.cooldownUntil ?? 0) > nowFn()) {
        if (await waitForCooldown()) continue;
        finalizeCancelled(item);
        return;
      }
      attempt += 1;
      item.status = "running";
      item.updatedAt = nowFn();
      try {
        const outcome = await options.worker(item, {
          signal,
          attempt,
          now: nowFn(),
        });
        const gained = Math.max(0, Math.floor(outcome.completedOutputs));
        item.completedOutputs = Math.min(
          item.requestedOutputs,
          item.completedOutputs + gained,
        );
        item.updatedAt = nowFn();
        item.status = nextBatchStatus(
          item.requestedOutputs,
          item.completedOutputs,
          outcome.settled === true,
        );
        if (outcome.settled || item.status === "succeeded") return;
      } catch (error) {
        item.updatedAt = nowFn();
        if (signal.aborted) {
          finalizeCancelled(item);
          return;
        }
        item.error = errorMessageOf(error);
        if (!isRetryableWorkerError(error) || attempt >= maxAttempts) {
          item.status = nextBatchStatus(
            item.requestedOutputs,
            item.completedOutputs,
            true,
          );
          return;
        }
        item.status = nextBatchStatus(
          item.requestedOutputs,
          item.completedOutputs,
          false,
        );
        const delay = retryDelayMs(
          attempt,
          isRateLimitError(error) ? retryAfterSecondsOf(error) : undefined,
        );
        cooldown.cooldownUntil = Math.max(
          cooldown.cooldownUntil ?? 0,
          nowFn() + delay,
        );
      }
    }
    item.error =
      item.error ?? "max attempts reached before all outputs completed";
    item.status = nextBatchStatus(
      item.requestedOutputs,
      item.completedOutputs,
      true,
    );
    item.updatedAt = nowFn();
  };

  const poolWorker = async (): Promise<void> => {
    while (cursor < items.length && !signal.aborted) {
      if ((cooldown.cooldownUntil ?? 0) > nowFn()) {
        if (!(await waitForCooldown())) return;
        continue;
      }
      const item = claimNext();
      if (!item) return;
      if (!canStartQueueItem(item, health, nowFn())) continue;
      health.activeJobs += 1;
      try {
        await processItem(item);
      } finally {
        health.activeJobs -= 1;
      }
    }
  };

  await Promise.all(Array.from({ length: limit }, () => poolWorker()));

  signal.removeEventListener("abort", cancelQueued);

  // Safety net: never leak a non-terminal item after the pool settles.
  for (const item of items) {
    if (item.status === "queued" || item.status === "running") {
      item.status = signal.aborted
        ? "cancelled"
        : nextBatchStatus(item.requestedOutputs, item.completedOutputs, true);
      item.updatedAt = nowFn();
    }
  }
  return [...items];
}
