import type { ProviderConnection } from "../../domain/providerConnections.ts";
import {
  rankAccounts,
  type RoutedAccount,
  type RoutingMode,
} from "../../domain/routingGroups.ts";
import { enabledModelsForConnection } from "../../integrations/providers/modelCatalogPreferences.ts";
import { readProviderConnections } from "../../integrations/providers/providerStore.ts";
import {
  readGatewayPreferences,
  gatewaySettingsSchema,
  type GatewayPreferences,
} from "./gatewayPreferences.ts";

export function accountsFromConnections(
  connections: readonly ProviderConnection[],
  now = Date.now(),
): RoutedAccount[] {
  return connections.map((connection, index) => ({
    id: connection.id,
    priority: connection.priority ?? index,
    remaining:
      connection.state === "disabled" || connection.state === "quarantined"
        ? 0
        : Math.max(
            0,
            connection.concurrencyLimit - (connection.activeJobs ?? 0),
          ),
    used: connection.activeJobs ?? 0,
    resetAt: connection.cooldownUntil ?? now + 3_600_000,
    healthy:
      (connection.state === "active" || connection.state === "degraded") &&
      (connection.activeJobs ?? 0) < connection.concurrencyLimit &&
      (connection.cooldownUntil ?? 0) <= now,
    periodHours: 1,
  }));
}

export interface TextRouteTarget {
  providerBaseUrl: string;
  credentialRef?: string;
  protocol?: ProviderConnection["protocol"];
  authMode?: ProviderConnection["authMode"];
  model: string;
}

export function isEnabledTextRoute(target: TextRouteTarget): boolean {
  return readProviderConnections().some(
    (connection) =>
      connection.baseUrl === target.providerBaseUrl &&
      connection.credentialRef === target.credentialRef &&
      connection.protocol === target.protocol &&
      connection.authMode === target.authMode &&
      (connection.state === "active" || connection.state === "degraded") &&
      enabledModelsForConnection(connection).some(
        (m) => m.kind === "text" && m.id === target.model,
      ),
  );
}

/** Rank saved connections for a text request. A single match keeps the caller route. */
export function textRoutePlan(
  input: TextRouteTarget,
  prefs: GatewayPreferences | undefined = readGatewayPreferences(),
): TextRouteTarget[] {
  const original = [input];
  if (prefs?.routeMode === "direct") return original;
  if (prefs?.routeMode === "pooled") {
    const safe = {
      gatewayUrl: gatewaySettingsSchema.shape.gatewayUrl.parse(
        prefs.gatewayUrl,
      ),
      gatewayCredentialRef:
        gatewaySettingsSchema.shape.gatewayCredentialRef.parse(
          prefs.gatewayCredentialRef,
        ),
    };
    return [
      {
        model: input.model,
        providerBaseUrl: safe.gatewayUrl,
        credentialRef: safe.gatewayCredentialRef,
        protocol: "openai-chat",
        authMode: safe.gatewayCredentialRef ? "api-key" : "none",
      },
    ];
  }
  if (!prefs || typeof window === "undefined") return original;
  const matched = readProviderConnections().filter(
    (connection) =>
      connection.kind !== "user_oauth_local" &&
      enabledModelsForConnection(connection).some(
        (model) => model.id === input.model && model.kind === "text",
      ) &&
      (connection.state === "active" || connection.state === "degraded") &&
      Boolean(connection.baseUrl),
  );
  if (matched.length < 2) return original;
  const ids = rankAccounts(
    prefs.mode,
    accountsFromConnections(matched),
    Date.now(),
    prefs.cursor,
  );
  const ordered = ids
    .map((id) => matched.find((connection) => connection.id === id))
    .filter((connection): connection is ProviderConnection =>
      Boolean(connection),
    );
  if (!ordered.length) return original;
  return ordered.map((connection) => ({
    providerBaseUrl: connection.baseUrl ?? input.providerBaseUrl,
    credentialRef: connection.credentialRef,
    protocol: connection.protocol,
    authMode: connection.authMode,
    model: input.model,
  }));
}

export function rankedConnectionIds(
  connections: readonly ProviderConnection[],
  mode: RoutingMode,
  cursor = 0,
  now = Date.now(),
): string[] {
  return rankAccounts(
    mode,
    accountsFromConnections(connections, now),
    now,
    cursor,
  );
}
