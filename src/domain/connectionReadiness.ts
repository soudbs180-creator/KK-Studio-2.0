import { z } from "zod";
import {
  isConnectionReady,
  type ProviderConnection,
} from "./providerConnections.ts";

/**
 * Display-only projection. It is derived from the authoritative
 * providerConnections state, never a second source of truth.
 */
export const connectionReadinessSchema = z.enum([
  "available",
  "unavailable",
  "connected",
  "unhealthy",
  "exhausted",
  "cooldown",
  "cancelled",
  "unknown",
]);
export type ConnectionReadiness = z.infer<typeof connectionReadinessSchema>;

export interface ConnectionReadinessProbe {
  detected: boolean;
  connection?: Pick<
    ProviderConnection,
    "state" | "cooldownUntil" | "verificationStatus"
  >;
  /** Result of kk_connection_test; undefined means not tested yet. */
  testOk?: boolean;
  quotaExhausted?: boolean;
  credentialCancelled?: boolean;
  now?: number;
}

export function deriveConnectionReadiness(
  probe: ConnectionReadinessProbe,
): ConnectionReadiness {
  if (probe.credentialCancelled) return "cancelled";
  if (probe.quotaExhausted) return "exhausted";
  const connection = probe.connection;
  if (!connection) return probe.detected ? "available" : "unavailable";
  if (probe.testOk === false) return "unhealthy";
  const cooldownExpired =
    connection.state === "cooldown" &&
    isConnectionReady(connection, probe.now ?? Date.now());
  if (connection.state === "cooldown" && !cooldownExpired) return "cooldown";
  if (
    connection.state === "quarantined" ||
    connection.state === "disabled" ||
    connection.state === "degraded"
  )
    return "unhealthy";
  if (connection.state !== "active" && !cooldownExpired) return "unknown";
  // A cooldown expiry only permits another attempt (isConnectionReady), it is
  // not a fresh health probe. Require a successful test before showing success.
  if (probe.testOk !== true) return "unknown";
  // Unverified connections must never be displayed as a successful setup.
  if (connection.verificationStatus !== "verified") return "unknown";
  return "connected";
}

export function isVerifiedConnection(readiness: ConnectionReadiness): boolean {
  return readiness === "connected";
}

export const capabilitySupportSchema = z.enum([
  "unsupported",
  "unknown",
  "supported",
]);
export type CapabilitySupport = z.infer<typeof capabilitySupportSchema>;

// A scoped declaration can reduce inherited support. An omitted override
// preserves the known parent; an undeclared parent starts unknown.
export function narrowCapabilitySupport(
  upstream: CapabilitySupport = "unknown",
  scoped?: CapabilitySupport,
): CapabilitySupport {
  if (scoped === undefined) return upstream;
  if (upstream === "unsupported" || scoped === "unsupported")
    return "unsupported";
  return upstream === "supported" && scoped === "supported"
    ? "supported"
    : "unknown";
}
