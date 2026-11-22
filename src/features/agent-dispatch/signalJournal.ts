import type { SignalIdentity } from "../../domain/agentSignalPipeline.ts";

export const SIGNAL_JOURNAL_CAPACITY = 2048;
export const SIGNAL_RECEIPT_TTL_MS = 24 * 60 * 60 * 1000;

type Receipt<Result> =
  | { target: string; status: "pending" }
  | { target: string; status: "applied"; result: Result; expiresAt: number };

/** Shares the lifetime of the in-memory state updated by the action. */
export class LocalSignalJournal<Result> {
  private readonly receipts = new Map<string, Receipt<Result>>();
  private readonly activeScopes = new Set<string>();

  apply(
    identity: SignalIdentity,
    target: string,
    now: number,
    run: () => { result: Result; applied: boolean },
  ): Result {
    const { scopeKey, id } = identity;
    if (
      typeof scopeKey !== "string" ||
      !/^(?:session|canvas|task):\S{1,160}$/.test(scopeKey) ||
      typeof id !== "string" ||
      !/^\S{1,160}$/.test(id) ||
      typeof target !== "string" ||
      target.length === 0 ||
      target.length > 160 ||
      !Number.isFinite(now)
    )
      throw new Error("Invalid signal identity or timestamp");

    const key = JSON.stringify([scopeKey, id]);
    const prior = this.receipts.get(key);
    if (prior?.status === "applied" && prior.expiresAt > now) {
      if (prior.target !== target)
        throw new Error("Signal identity target conflict");
      return prior.result;
    }
    if (this.activeScopes.has(scopeKey))
      throw new Error("Signal scope is already processing");
    this.receipts.delete(key);
    if (this.receipts.size >= SIGNAL_JOURNAL_CAPACITY) {
      for (const [id, receipt] of this.receipts) {
        if (receipt.status === "applied" && receipt.expiresAt <= now)
          this.receipts.delete(id);
      }
      if (this.receipts.size >= SIGNAL_JOURNAL_CAPACITY)
        throw new Error("Signal journal is full");
    }

    this.activeScopes.add(scopeKey);
    this.receipts.set(key, { target, status: "pending" });
    try {
      const { result, applied } = run();
      if (applied) {
        this.receipts.set(key, {
          target,
          status: "applied",
          result,
          expiresAt: now + SIGNAL_RECEIPT_TTL_MS,
        });
      } else this.receipts.delete(key);
      return result;
    } catch (error) {
      this.receipts.delete(key);
      throw error;
    } finally {
      this.activeScopes.delete(scopeKey);
    }
  }
}
