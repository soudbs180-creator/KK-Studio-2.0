/**
 * Feature flags for unfinished / cloud-only surfaces.
 * Hide by default; keep code. Override with KK_FF_<FLAG>=1.
 * KK_FF_* are snapshotted at build time by vite.config.ts (dist has no
 * process.env), and may still be overridden by VITE_KK_FF_* or Node process.env.
 */

import {
  FEATURE_ENTRIES,
  type FeatureEntryId,
  type FeatureFlagId,
} from "../../packages/creation-contracts/routeRegistry.ts";

export type { FeatureFlagId };
export const FEATURE_FLAG_IDS = Object.keys(FEATURE_ENTRIES) as FeatureFlagId[];

declare const __KK_FF_BUILD_ENV__: Record<string, string | undefined>;

function envSource(): Record<string, string | undefined> {
  // Injected by Vite; absent when unit tests import this module in Node.
  const buildEnv: Record<string, string | undefined> =
    typeof __KK_FF_BUILD_ENV__ === "undefined" ? {} : __KK_FF_BUILD_ENV__;
  const browserEnv =
    typeof import.meta !== "undefined" ? import.meta.env : undefined;
  const merged = { ...buildEnv };
  for (const id of FEATURE_FLAG_IDS) {
    const key = featureFlagEnvKey(id);
    const value = browserEnv?.["VITE_" + key];
    if (typeof value === "string") merged[key] = value;
  }
  if (typeof process !== "undefined" && process.env)
    return { ...merged, ...process.env };
  return merged;
}

/** accountCloud → KK_FF_ACCOUNT_CLOUD */
export function featureFlagEnvKey(id: FeatureFlagId): string {
  return `KK_FF_${id.replace(/([A-Z])/g, "_$1").toUpperCase()}`;
}

function parseEnvToggle(raw: string | undefined): boolean | undefined {
  if (raw === undefined) return undefined;
  const value = raw.trim().toLowerCase();
  if (value === "1" || value === "true" || value === "on" || value === "yes")
    return true;
  if (value === "0" || value === "false" || value === "off" || value === "no")
    return false;
  return undefined;
}

export function readFeatureFlagDefaults(): Record<FeatureFlagId, boolean> {
  return Object.fromEntries(
    FEATURE_FLAG_IDS.map((id) => [id, FEATURE_ENTRIES[id].enabled]),
  ) as Record<FeatureFlagId, boolean>;
}

export function isEnabled(
  id: FeatureFlagId,
  env: Record<string, string | undefined> = envSource(),
): boolean {
  const override = parseEnvToggle(env[featureFlagEnvKey(id)]);
  if (override !== undefined) return override;
  return FEATURE_ENTRIES[id].enabled;
}

export function listFeatureFlags(
  env: Record<string, string | undefined> = envSource(),
): Record<FeatureFlagId, boolean> {
  const result = readFeatureFlagDefaults();
  for (const id of FEATURE_FLAG_IDS) result[id] = isEnabled(id, env);
  return result;
}

export function isFeatureEntryEnabled(
  entry: FeatureEntryId,
  env?: Record<string, string | undefined>,
): boolean {
  return FEATURE_FLAG_IDS.some(
    (id) => FEATURE_ENTRIES[id].entry === entry && isEnabled(id, env),
  );
}
