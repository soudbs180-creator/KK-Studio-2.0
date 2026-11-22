import type { ProviderConnection } from "../../domain/providerConnections.ts";
import { requestConfigCredential } from "./configAgentRuntime.ts";

export interface MissingCredentialError extends Error {
  missingCredential: ProviderConnection;
}

/** Structural guard keeps the creation slice out of the providers slice. */
export function isMissingCredentialError(
  error: unknown,
): error is MissingCredentialError {
  if (!(error instanceof Error)) return false;
  const target = (error as Error & { missingCredential?: unknown })
    .missingCredential;
  if (!target || typeof target !== "object") return false;
  const connection = target as Partial<ProviderConnection>;
  return (
    typeof connection.id === "string" &&
    connection.id.length > 0 &&
    typeof connection.baseUrl === "string" &&
    connection.baseUrl.length > 0
  );
}

export interface CredentialResumePorts {
  requestCredential(
    connection: ProviderConnection,
    signal?: AbortSignal,
  ): Promise<{ status: "provided" | "cancelled" }>;
}

const browserPorts: CredentialResumePorts = {
  requestCredential: (connection, signal) =>
    requestConfigCredential(connection, signal),
};

export type CredentialResumeResult<T> =
  { resumed: true; value: T } | { resumed: false };

/**
 * A model operation suspended on a missing API Key replays exactly once after
 * the 1.1 credential dialog reports `provided`. Cancellation/timeouts fall back
 * to the original error so the caller still opens the settings page.
 */
export async function resumeAfterCredential<T>(
  error: unknown,
  retry: () => Promise<T>,
  ports: CredentialResumePorts = browserPorts,
  signal?: AbortSignal,
): Promise<CredentialResumeResult<T>> {
  if (!isMissingCredentialError(error)) return { resumed: false };
  const { status } = await ports.requestCredential(
    error.missingCredential,
    signal,
  );
  if (status !== "provided") return { resumed: false };
  return { resumed: true, value: await retry() };
}
