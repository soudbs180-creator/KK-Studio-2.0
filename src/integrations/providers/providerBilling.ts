import { invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import type { ProviderConnection } from "../../domain/providerConnections.ts";
import { providerChannel } from "../../domain/modelChannels.ts";
import { getSessionApiKey } from "./credentialVault.ts";

const amount = z.number().finite().nullish();
const usageSchema = z.object({
  mode: z.enum(["quota_limited", "unrestricted"]),
  isValid: z.boolean(),
  remaining: amount,
  balance: amount,
  unit: z.string().trim().min(1).max(12).nullish(),
  quota: z.object({ remaining: amount, used: amount, limit: amount }).nullish(),
});
const rateSchema = z.object({
  object: z.literal("sub2api.key_billing"),
  schema_version: z.literal(1),
  billing_scope: z.literal("token"),
  effective_rate_multiplier: z.number().finite().positive(),
});

export type ProviderBilling =
  | {
      state: "ready";
      valid?: boolean;
      balance?: number;
      remaining?: number;
      used?: number;
      limit?: number;
      multiplier?: number;
      unit?: string;
    }
  | { state: "credential" | "unavailable" | "unsupported" };

type Reply = { status: number; body?: unknown };

export function canReadProviderBilling(connection: ProviderConnection) {
  return (
    providerChannel(connection) === "relay" &&
    (connection.kind === "user_byok" || connection.kind === "managed_api") &&
    connection.authMode !== "none" &&
    !["anthropic", "azure-openai", "ollama"].includes(
      connection.protocol ?? "",
    ) &&
    connection.baseUrl?.startsWith("https://") === true
  );
}

export function parseProviderBilling(
  usage: Reply,
  rate: Reply,
): ProviderBilling {
  const usageData =
    usage.status === 200 ? usageSchema.safeParse(usage.body).data : undefined;
  const rateData =
    rate.status === 200 ? rateSchema.safeParse(rate.body).data : undefined;
  if (!usageData && !rateData) {
    return {
      state: [usage, rate].some(
        ({ status }) =>
          status === 0 ||
          status === 401 ||
          status === 403 ||
          status === 429 ||
          status >= 500,
      )
        ? "unavailable"
        : "unsupported",
    };
  }
  return {
    state: "ready",
    valid: usageData?.isValid,
    balance: usageData?.balance ?? undefined,
    remaining: usageData?.quota?.remaining ?? usageData?.remaining ?? undefined,
    used: usageData?.quota?.used ?? undefined,
    limit: usageData?.quota?.limit ?? undefined,
    unit: usageData?.unit ?? undefined,
    multiplier: rateData?.effective_rate_multiplier,
  };
}

export async function readProviderBilling(
  connection: ProviderConnection,
): Promise<ProviderBilling> {
  if (!canReadProviderBilling(connection) || !connection.baseUrl)
    return { state: "unsupported" };
  const baseUrl = connection.baseUrl;
  if (isTauri()) {
    const replies = await invoke<[Reply, Reply] | null>(
      "provider_billing_read",
      {
        connectionId: connection.id,
      },
    );
    return replies ? parseProviderBilling(...replies) : { state: "credential" };
  }
  const key = getSessionApiKey(baseUrl, connection.credentialRef);
  if (!key) return { state: "credential" };
  const endpoint = new URL(baseUrl);
  const path = endpoint.pathname.replace(/\/+$/, "");
  const versioned = /\/v\d+(?:beta\d*)?$/.test(path) ? path : path + "/v1";
  const signal = AbortSignal.timeout(6000);
  async function get(suffix: string): Promise<Reply> {
    const url = new URL(endpoint);
    url.pathname = versioned + suffix;
    try {
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${key}` },
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
        signal,
      });
      return {
        status: response.status,
        body: response.ok
          ? await response.json().catch(() => undefined)
          : undefined,
      };
    } catch {
      return { status: 0 };
    }
  }
  return parseProviderBilling(
    ...(await Promise.all([get("/usage"), get("/sub2api/billing")])),
  );
}
