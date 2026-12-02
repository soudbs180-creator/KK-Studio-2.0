import { BROWSER_STORAGE_KEYS } from "../../runtime/storage-contract.ts";
import { isRoutingMode, type RoutingMode } from "../../domain/routingGroups.ts";
import { z } from "zod";
import { assertCredentialRef } from "./credentials.ts";

export type GatewayRouteMode = "direct" | "pooled";
export type GatewayPreferenceStorage = Pick<Storage, "getItem" | "setItem">;

const loopbackUrl = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}, "GATEWAY_LOOPBACK_REQUIRED");

export const gatewaySettingsSchema = z
  .object({
    routeMode: z.enum(["direct", "pooled"]).default("direct"),
    mode: z
      .enum(["smart", "order", "rotate", "usage", "pace"])
      .default("smart"),
    maskOutbound: z.boolean().default(true),
    maxConcurrency: z.number().int().min(1).max(4).default(4),
    accountConcurrency: z.number().int().min(1).max(4).default(1),
    gatewayUrl: loopbackUrl.default("http://127.0.0.1:4318/v1"),
    gatewayCredentialRef: z.string().transform(assertCredentialRef).optional(),
  })
  .strict();
export type GatewaySettings = z.infer<typeof gatewaySettingsSchema>;

export interface GatewayPreferences {
  mode: RoutingMode;
  maskOutbound: boolean;
  cursor: number;
  routeMode?: GatewayRouteMode;
  maxConcurrency?: number;
  accountConcurrency?: number;
  gatewayUrl?: string;
  gatewayCredentialRef?: string;
}

const KEY = BROWSER_STORAGE_KEYS.gatewayRouting;

function browserStorage(): Storage | undefined {
  try {
    if (typeof localStorage === "undefined") return undefined;
    return localStorage;
  } catch {
    return undefined;
  }
}

export function readGatewayPreferences(
  storage: GatewayPreferenceStorage | undefined = browserStorage(),
): GatewayPreferences | undefined {
  if (!storage) return undefined;
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<GatewayPreferences>;
    if (!parsed.mode || !isRoutingMode(parsed.mode)) return undefined;
    const { cursor, ...settings } = parsed;
    return {
      ...gatewaySettingsSchema.parse(settings),
      cursor: Number.isFinite(cursor) ? Number(cursor) : 0,
    };
  } catch {
    return undefined;
  }
}

export function writeGatewayPreferences(
  next: GatewayPreferences,
  storage: GatewayPreferenceStorage | undefined = browserStorage(),
): boolean {
  const { cursor, ...settings } = {
    ...readGatewayPreferences(storage),
    ...next,
  };
  const safe = {
    ...gatewaySettingsSchema.parse(settings),
    cursor: Number.isFinite(cursor) ? cursor : 0,
  };
  if (!storage) return false;
  try {
    storage.setItem(KEY, JSON.stringify(safe));
  } catch (error) {
    void error;
    return false;
  }
  if (typeof window !== "undefined")
    window.dispatchEvent(new Event("kk:gateway-preferences"));
  return true;
}

export function bumpGatewayCursor(): void {
  const current = readGatewayPreferences();
  if (!current) return;
  writeGatewayPreferences({ ...current, cursor: current.cursor + 1 });
}
