import {
  INITIAL_ONBOARDING_CONFIG,
  assertOnboardingConfigSafe,
  onboardingConfigSchema,
  type OnboardingConfig,
} from "../domain/onboardingState.ts";
import { BROWSER_STORAGE_KEYS } from "./storage-contract.ts";

/**
 * Runtime persistence for the first-run onboarding config.
 *
 * Owns IO, optimistic locking, snapshots and subscriptions. The domain module
 * stays pure; this module never handles credentials (the config schema is
 * strict and guarded by assertOnboardingConfigSafe).
 */
export const ONBOARDING_STORAGE_KEY = BROWSER_STORAGE_KEYS.onboarding;
export const ONBOARDING_SNAPSHOT_KEY = `${ONBOARDING_STORAGE_KEY}:snapshot`;
/** Damaged payloads are preserved, never silently deleted (C-FACT-03). */
export const ONBOARDING_CORRUPT_KEY = `${ONBOARDING_STORAGE_KEY}:corrupt`;

export interface OnboardingKeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createMemoryOnboardingStore(): OnboardingKeyValueStore {
  const entries = new Map<string, string>();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => {
      entries.set(key, value);
    },
    removeItem: (key) => {
      entries.delete(key);
    },
  };
}

export function createBrowserOnboardingStore(): OnboardingKeyValueStore {
  if (typeof localStorage === "undefined") return createMemoryOnboardingStore();
  return localStorage;
}

export type OnboardingWriteCode =
  "ok" | "revision_conflict" | "invalid_config" | "storage_error";

export interface OnboardingWriteResult {
  code: OnboardingWriteCode;
  /** Always the effective config; callers must never assume a failed write. */
  config: OnboardingConfig;
}

export interface OnboardingRepository {
  read(): OnboardingConfig;
  write(
    next: OnboardingConfig,
    expectedRevision?: number,
  ): OnboardingWriteResult;
  rollback(): OnboardingWriteResult;
  reset(): void;
  subscribe(listener: () => void): () => void;
}

function parseStored(raw: string | null): OnboardingConfig | null {
  if (!raw) return null;
  try {
    const parsed = onboardingConfigSchema.safeParse(JSON.parse(raw) as unknown);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function createOnboardingRepository(
  store: OnboardingKeyValueStore = createBrowserOnboardingStore(),
): OnboardingRepository {
  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of listeners) {
      try {
        listener();
      } catch (err) {
        // One broken subscriber must not break the others or the write.
        console.warn("[onboarding-store] subscriber failed:", err);
      }
    }
  }

  function safeGet(key: string): string | null {
    try {
      return store.getItem(key);
    } catch {
      return null;
    }
  }

  function read(): OnboardingConfig {
    const raw = safeGet(ONBOARDING_STORAGE_KEY);
    const parsed = parseStored(raw);
    if (parsed) return parsed;
    if (raw) {
      try {
        store.setItem(ONBOARDING_CORRUPT_KEY, raw);
        store.removeItem(ONBOARDING_STORAGE_KEY);
      } catch (err) {
        // Preserving the damaged payload is best-effort, never fatal.
        console.warn(
          "[onboarding-store] preserve corrupt payload failed:",
          err,
        );
      }
    }
    return INITIAL_ONBOARDING_CONFIG;
  }

  function write(
    next: OnboardingConfig,
    expectedRevision?: number,
  ): OnboardingWriteResult {
    try {
      assertOnboardingConfigSafe(next);
    } catch {
      return { code: "invalid_config", config: read() };
    }
    const current = read();
    if (expectedRevision !== undefined && current.revision !== expectedRevision)
      return { code: "revision_conflict", config: current };
    try {
      const previous = store.getItem(ONBOARDING_STORAGE_KEY);
      if (previous) store.setItem(ONBOARDING_SNAPSHOT_KEY, previous);
      store.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(next));
    } catch {
      return { code: "storage_error", config: current };
    }
    notify();
    return { code: "ok", config: next };
  }

  /** Roll back to the last pre-write snapshot with a fresh monotonic revision. */
  function rollback(): OnboardingWriteResult {
    const snapshot = parseStored(safeGet(ONBOARDING_SNAPSHOT_KEY));
    const current = read();
    if (!snapshot) return { code: "invalid_config", config: current };
    return write({ ...snapshot, revision: current.revision + 1 });
  }

  function reset(): void {
    try {
      store.removeItem(ONBOARDING_STORAGE_KEY);
      store.removeItem(ONBOARDING_SNAPSHOT_KEY);
    } catch (err) {
      // A failed reset leaves the previous config intact.
      console.warn("[onboarding-store] reset failed:", err);
    }
    notify();
  }

  return {
    read,
    write,
    rollback,
    reset,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
