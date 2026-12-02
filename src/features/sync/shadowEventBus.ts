import { invoke, isTauri } from "@tauri-apps/api/core";
import { signalPipeline } from "../../../packages/creation-contracts/index.ts";
import type {
  AppendEventInput,
  CanvasEventRecord,
  CheckpointMode,
  CheckpointResult,
  PruneOptions,
  PruneResult,
} from "./eventTypes.ts";

/**
 * Non-blocking, micro-batched ShadowEventBus client.
 * Captures canvas user interactions and agent operations in the background
 * without blocking UI thread execution (<2ms overhead).
 */
class CanvasEventJournal {
  private queue: CanvasEventRecord[] = [];
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private nodeRevisions = new Map<string, number>();
  private eventScope = {};

  /**
   * Get the last recorded revision for a node. Returns 0 if never recorded.
   */
  public getNodeRevision(nodeId: string): number {
    return this.nodeRevisions.get(nodeId) ?? 0;
  }

  /**
   * Explicitly set the tracked revision for a node.
   */
  public setNodeRevision(nodeId: string, rev: number): void {
    this.nodeRevisions.set(nodeId, rev);
  }

  /**
   * Increment and retrieve the new revision for a node.
   */
  public bumpNodeRevision(nodeId: string): { baseRev: number; newRev: number } {
    const baseRev = this.getNodeRevision(nodeId);
    const newRev = baseRev + 1;
    this.setNodeRevision(nodeId, newRev);
    return { baseRev, newRev };
  }

  /**
   * Subscribe to local event emissions (used by test harnesses and live monitors).
   */
  public subscribe(cb: (event: CanvasEventRecord) => void): () => void {
    const scope = this.eventScope;
    return signalPipeline.subscribe<CanvasEventRecord>(
      scope,
      "canvas.recorded",
      (record) => {
        if (this.eventScope === scope) cb(structuredClone(record));
      },
    );
  }

  /**
   * Emit an event into the shadow buffer.
   * Assigns UUID and timestamp, updates revision cache, and schedules micro-batch flush.
   */
  public emit(input: AppendEventInput): CanvasEventRecord {
    return signalPipeline.run(
      { kind: "canvas.edit", payload: input },
      (source) => ({
        kind: "canvas.edit.recorded",
        payload: this.toRecord(source.payload),
      }),
      (signal) => ({ kind: "canvas.journal.append", payload: signal.payload }),
      ({ payload: record }) => {
        this.setNodeRevision(record.targetNodeId, record.newRev);
        this.queue.push(record);
        this.scheduleFlush();
        void signalPipeline.publish(this.eventScope, "canvas.recorded", record);
        return record;
      },
    );
  }

  private toRecord(input: AppendEventInput): CanvasEventRecord {
    const targetNodeId = input.targetNodeId ?? input.target ?? "canvas";
    const eventType = input.eventType ?? input.type ?? "canvas.node.updated";

    const baseRev =
      input.baseRev ?? input.base_rev ?? this.getNodeRevision(targetNodeId);
    const newRev = input.newRev ?? input.new_rev ?? baseRev + 1;

    const eventId =
      input.eventId ??
      input.id ??
      (typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `evt-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);

    const createdAt = input.createdAt ?? input.timestamp ?? Date.now();

    return {
      eventId,
      commandId: input.commandId,
      batchId: input.batchId,
      eventType: eventType as CanvasEventRecord["eventType"],
      targetNodeId,
      actor: input.actor ?? "designer",
      baseRev,
      newRev,
      payload: input.payload ?? {},
      idempotencyKey: input.idempotencyKey ?? input.idempotency_key,
      createdAt,
    };
  }

  /**
   * Schedule a micro-batch flush within 16ms to avoid IPC chatter.
   */
  private scheduleFlush(): void {
    if (this.flushTimer !== null) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, 16);
  }

  /**
   * Flush pending queued events to Tauri backend SQLite EventBus.
   * Non-blocking: catches and ignores errors in browser or during app shutdown.
   */
  public async flush(): Promise<void> {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (!this.queue.length) return;

    const batch = [...this.queue];
    this.queue = [];

    let isDesktop: boolean;
    try {
      isDesktop = isTauri();
    } catch {
      isDesktop = false;
    }

    if (!isDesktop) {
      return;
    }

    try {
      await invoke("event_bus_append", { events: batch });
    } catch (err) {
      console.warn("[ShadowEventBus] Append failed (non-blocking):", err);
    }
  }

  /**
   * Request an explicit SQLite WAL checkpoint (defaults to TRUNCATE).
   * Smoothly consolidates the WAL buffer into the main SQLite database and truncates the -wal file.
   */
  public async checkpoint(
    mode?: CheckpointMode,
  ): Promise<CheckpointResult | null> {
    let isDesktop: boolean;
    try {
      isDesktop = isTauri();
    } catch {
      isDesktop = false;
    }
    if (!isDesktop) return null;

    try {
      return await invoke<CheckpointResult>("event_bus_checkpoint", { mode });
    } catch (err) {
      console.warn("[ShadowEventBus] Checkpoint failed:", err);
      return null;
    }
  }

  /**
   * Prune older historical events based on sequence floor, retain latest N, or timestamp.
   * Prevents SQLite database from expanding unboundedly over long sessions.
   */
  public async prune(options: PruneOptions): Promise<PruneResult | null> {
    let isDesktop: boolean;
    try {
      isDesktop = isTauri();
    } catch {
      isDesktop = false;
    }
    if (!isDesktop) return null;

    try {
      return await invoke<PruneResult>("event_bus_prune", { options });
    } catch (err) {
      console.warn("[ShadowEventBus] Prune failed:", err);
      return null;
    }
  }

  public getQueueLength(): number {
    return this.queue.length;
  }

  public reset(): void {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.queue = [];
    this.nodeRevisions.clear();
    this.eventScope = {};
  }
}

export { CanvasEventJournal as ShadowEventBus };
export const shadowEventBus = new CanvasEventJournal();
