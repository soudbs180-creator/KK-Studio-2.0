import { createPluginConfigExtension } from "./configAgentPlugins.ts";
import {
  assertConfigPayloadSafe,
  configPermission,
  type ConfigActionReceipt,
  DEFAULT_CONFIG_BUDGET,
  isConfigToolName,
  parseConfigToolInput,
  safeConfigToolResult,
  type ConfigToolName,
} from "../../domain/configTools.ts";
import type { ProviderConnection } from "../../domain/providerConnections.ts";
import { credentialId } from "../../integrations/providers/credentialVault.ts";
import {
  normalizeProviderConnection,
  mergeProviderConnection,
} from "../../integrations/providers/providerStore.ts";
import {
  providerConfigSchema,
  mergeProviderConnections,
} from "./providerConfigIO.ts";
import { connectionFingerprint } from "./providerTargetRenderers.ts";

export interface ConfigState {
  connections: ProviderConnection[];
  revision: number | null;
}
export interface ConfigActionRecord {
  requestId: string;
  inputHash: string;
  result: Record<string, unknown>;
}
export interface ConfigSnapshot {
  id: string;
  createdAt: string;
  connections: ProviderConnection[];
  plugins?: Record<string, unknown>;
  actionRecord?: ConfigActionRecord;
}
export interface ConfigPluginSettingsPort {
  read(): Promise<Record<string, unknown>>;
  write(
    next: Record<string, unknown>,
    previous: Record<string, unknown>,
  ): Promise<void>;
  validate(draft: Record<string, unknown>): Record<string, unknown>;
  schemas(): Record<string, unknown>;
  confirm(pluginIds: readonly string[], signal?: AbortSignal): Promise<boolean>;
}
export interface ConfigToolPorts {
  plugins?: ConfigPluginSettingsPort;
  read(): Promise<ConfigState>;
  write(
    connections: ProviderConnection[],
    previous: ConfigState,
  ): Promise<void>;
  saveSnapshot(snapshot: ConfigSnapshot): Promise<void>;
  loadSnapshot(id: string): Promise<unknown>;
  loadAction?(requestId: string): Promise<ConfigActionRecord | undefined>;
  updateAction?(snapshotId: string, action: ConfigActionRecord): Promise<void>;
  capabilities(connections: ProviderConnection[]): Promise<unknown[]>;
  requestCredential(
    connection: ProviderConnection,
    signal?: AbortSignal,
  ): Promise<{ status: "provided" | "cancelled" }>;
  testConnection(
    connection: ProviderConnection,
    signal?: AbortSignal,
  ): Promise<{ ok: boolean; modelCount: number }>;
  notify(
    message: string,
    snapshotId: string,
    receipt?: ConfigActionReceipt,
  ): void;
  notifyUncertain?(receipt: ConfigActionReceipt): void;
  notifyCancelled?(receipt: ConfigActionReceipt): void;
  withLock?<T>(run: () => Promise<T>): Promise<T>;
  withMutationLease?<T>(run: () => Promise<T>): Promise<T>;
}

function parseConnections(value: unknown): ProviderConnection[] {
  assertConfigPayloadSafe(value);
  const parsed = providerConfigSchema.safeParse(value);
  if (
    !parsed.success ||
    new Set(parsed.data.connections.map((item) => item.id)).size !==
      parsed.data.connections.length
  )
    throw new Error("CONFIG_INVALID");
  return parsed.data.connections.map(
    (item) =>
      JSON.parse(
        JSON.stringify(normalizeProviderConnection(item)!),
      ) as ProviderConnection,
  );
}

const leaseFields = ["activeJobs", "activeLeaseIds"] as const;
const healthFields = [
  "cooldownUntil",
  "lastHealthCheckAt",
  "healthRevision",
  "verificationStatus",
  "lastSuccessfulGenerationAt",
] as const;
export function mergeConfigRuntime(
  target: ProviderConnection,
  live: ProviderConnection,
  health = true,
): ProviderConnection {
  if (
    credentialBinding(target) !== credentialBinding(live) ||
    target.credentialRef !== live.credentialRef ||
    target.model !== live.model
  )
    return target;
  const merged = { ...target };
  for (const key of [...leaseFields, ...(health ? healthFields : [])]) {
    if (key in live) Object.assign(merged, { [key]: live[key] });
    else delete merged[key];
  }
  if (health && target.state !== "disabled" && live.state !== "disabled")
    merged.state = live.state;
  return merged;
}

function credentialBinding(connection: ProviderConnection): string {
  const endpoint = connection.baseUrl
    ? new URL(connection.baseUrl).href.replace(/\/+$/, "")
    : "";
  return JSON.stringify([
    endpoint,
    connection.protocol ?? "openai-chat",
    connection.authMode ?? "api-key",
    connection.kind,
  ]);
}

/** A metadata edit must never redirect a vault reference to an unapproved peer. */
function bindDraftCredentials(
  previous: ProviderConnection[],
  incoming: ProviderConnection[],
): ProviderConnection[] {
  const known = new Map<string, Set<string>>();
  for (const connection of previous) {
    const ref =
      connection.credentialRef ?? credentialId(connection.baseUrl ?? "");
    const bindings = known.get(ref) ?? new Set<string>();
    bindings.add(credentialBinding(connection));
    known.set(ref, bindings);
  }
  return incoming.map((connection) => {
    const existing = previous.find((item) => item.id === connection.id);
    const changedPeer =
      !existing ||
      credentialBinding(existing) !== credentialBinding(connection);
    const ref =
      connection.credentialRef ??
      (!changedPeer ? existing?.credentialRef : undefined);
    if (ref) {
      const bindings = known.get(ref);
      if (!bindings?.has(credentialBinding(connection)))
        throw new Error("CONFIG_CREDENTIAL_BINDING");
    }
    return ref
      ? { ...connection, credentialRef: ref }
      : changedPeer && connection.baseUrl
        ? {
            ...connection,
            credentialRef: `config-credential-${crypto.randomUUID()}`,
          }
        : connection;
  });
}
const file = (connections: ProviderConnection[]) => ({
  version: 1,
  exportedAt: "2026-11-09T00:00:00.000Z",
  connections,
});
const fingerprint = (
  connections: ProviderConnection[],
  plugins?: Record<string, unknown>,
  schemas?: unknown,
) =>
  connectionFingerprint(
    JSON.stringify(
      plugins === undefined ? connections : { connections, plugins, schemas },
    ),
  );
export function diffConfig(
  previous: ProviderConnection[],
  next: ProviderConnection[],
) {
  const before = new Map(previous.map((item) => [item.id, item]));
  const after = new Map(next.map((item) => [item.id, item]));
  return {
    added: next.filter((item) => !before.has(item.id)).map((item) => item.id),
    removed: previous
      .filter((item) => !after.has(item.id))
      .map((item) => item.id),
    updated: next.flatMap((item) => {
      const original = before.get(item.id);
      if (!original) return [];
      const fields = [
        ...new Set([...Object.keys(original), ...Object.keys(item)]),
      ]
        .filter(
          (key) =>
            JSON.stringify(original[key as keyof ProviderConnection]) !==
            JSON.stringify(item[key as keyof ProviderConnection]),
        )
        .sort();
      return fields.length ? [{ id: item.id, fields }] : [];
    }),
  };
}

function prepareDraftConnections(
  connections: ProviderConnection[],
  draft: unknown,
): ProviderConnection[] {
  const incoming = bindDraftCredentials(connections, parseConnections(draft));
  const updated = incoming.map((connection) => {
    const previous = connections.find((item) => item.id === connection.id);
    const merged = mergeProviderConnection(connection, connections).find(
      (item) => item.id === connection.id,
    )!;
    if (!previous) {
      delete merged.activeJobs;
      delete merged.activeLeaseIds;
      merged.verificationStatus = "unverified";
      delete merged.lastSuccessfulGenerationAt;
    } else if (connection.state === "disabled" || previous.state === "disabled")
      merged.state = connection.state;
    return merged;
  });
  return parseConnections(
    file(mergeProviderConnections(connections, updated, "replace")),
  );
}

function restoreConfigSnapshot(
  snapshot: unknown,
  id: unknown,
  current: ProviderConnection[],
) {
  if (
    !snapshot ||
    typeof snapshot !== "object" ||
    (snapshot as ConfigSnapshot).id !== id
  )
    throw new Error("CONFIG_SNAPSHOT_NOT_FOUND");
  const saved = snapshot as ConfigSnapshot;
  const connections = parseConnections(file(saved.connections));
  if (
    connections.some((item) => item.activeJobs || item.activeLeaseIds?.length)
  )
    throw new Error("CONFIG_SNAPSHOT_BUSY");
  return {
    plugins: saved.plugins,
    connections: parseConnections(
      file(
        connections.map((item) => {
          const live = current.find((connection) => connection.id === item.id);
          return live ? mergeConfigRuntime(item, live) : item;
        }),
      ),
    ),
  };
}

async function fingerprintAction(name: string, input: Record<string, unknown>) {
  const canonical = JSON.stringify([name, input], (_key, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, value[key]]),
        )
      : value,
  );
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonical),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
export function createConfigToolHost(ports: ConfigToolPorts) {
  const pluginConfig = createPluginConfigExtension(ports.plugins);
  let queue: Promise<unknown> = Promise.resolve();
  const receipts = new Map<string, ConfigActionRecord>();
  async function execute(
    name: string,
    raw: unknown,
    signal?: AbortSignal,
  ): Promise<Record<string, unknown>> {
    if (!isConfigToolName(name)) throw new Error("CONFIG_UNKNOWN_TOOL");
    const input = parseConfigToolInput(name, raw);
    const mutation =
      name === "kk_config_apply" || name === "kk_config_rollback";
    const requestId =
      typeof input.requestId === "string" ? input.requestId : undefined;
    const identity = requestId ? await fingerprintAction(name, input) : "";
    async function run() {
      signal?.throwIfAborted();
      const prior =
        requestId &&
        (ports.loadAction
          ? await ports.loadAction(requestId)
          : receipts.get(requestId));
      if (prior) {
        if (prior.inputHash !== identity)
          throw new Error("CONFIG_REQUEST_CONFLICT");
        return structuredClone(prior.result);
      }
      const result =
        mutation && ports.withMutationLease
          ? await ports.withMutationLease(perform)
          : await perform();
      if (requestId && !ports.loadAction) {
        if (receipts.size >= 128) {
          const oldest = receipts.keys().next().value;
          if (oldest !== undefined) receipts.delete(oldest);
        }
        receipts.set(requestId, {
          requestId,
          inputHash: identity,
          result: structuredClone(result),
        });
      }
      return result;
    }
    async function perform() {
      const read = await ports.read();
      const current: ConfigState = {
        ...read,
        connections: parseConnections(file(read.connections)),
      };
      const plugins = await pluginConfig.read();
      const version = fingerprint(
        current.connections,
        plugins,
        pluginConfig.schemas(),
      );
      if (name === "kk_config_get")
        return {
          version,
          connections: current.connections,
          capabilities: await ports.capabilities(current.connections),
          health: current.connections.map((item) => ({
            connectionId: item.id,
            state: item.state,
            lastCheckedAt: item.lastHealthCheckAt ?? null,
            source: "saved-metadata",
          })),
          budget: DEFAULT_CONFIG_BUDGET,
          ...pluginConfig.metadata(plugins),
        };
      if (name === "kk_capability_status")
        return { capabilities: await ports.capabilities(current.connections) };
      if (name === "kk_credential_request" || name === "kk_connection_test") {
        const connection = current.connections.find(
          (item) => item.id === input.connectionId,
        );
        if (!connection) throw new Error("CONFIG_CONNECTION_NOT_FOUND");
        if (name === "kk_credential_request")
          return await ports.requestCredential(connection, signal);
        try {
          return {
            connectionId: connection.id,
            ...(await ports.testConnection(connection, signal)),
          };
        } catch {
          return {
            connectionId: connection.id,
            ok: false,
            modelCount: 0,
            code: signal?.aborted ? "cancelled" : "connection_failed",
          };
        }
      }
      let next: ProviderConnection[];
      let nextPlugins = plugins;
      const pluginDraft = pluginConfig.isDraft(input.draft);
      if (name === "kk_config_rollback") {
        const restored = restoreConfigSnapshot(
          await ports.loadSnapshot(String(input.snapshotId)),
          input.snapshotId,
          current.connections,
        );
        next = restored.connections;
        nextPlugins = pluginConfig.restore(restored.plugins, plugins);
      } else {
        try {
          if (pluginDraft) {
            nextPlugins = pluginConfig.propose(input.draft, plugins);
            next = current.connections;
          } else
            next = prepareDraftConnections(current.connections, input.draft);
        } catch (error) {
          const code =
            error instanceof Error &&
            /^CONFIG_(CREDENTIAL_BINDING|PLUGIN_UNAVAILABLE|PLUGIN_INVALID)$/.test(
              error.message,
            )
              ? error.message
              : "CONFIG_INVALID";
          if (name === "kk_config_propose")
            return { valid: false, errors: [code], version };
          // eslint-disable-next-line preserve-caught-error -- 故意丢弃原始错误，避免密钥/上游原文外泄
          throw new Error(code);
        }
      }
      const changedPlugins = pluginConfig.changed(plugins, nextPlugins);
      const connectionDiff = diffConfig(current.connections, next);
      const diff = { ...connectionDiff, ...pluginConfig.diff(changedPlugins) };
      if (name === "kk_config_propose")
        return {
          valid: true,
          version,
          diff,
          permission: configPermission("config.write"),
        };
      if (name !== "kk_config_apply" && name !== "kk_config_rollback")
        throw new Error("CONFIG_UNKNOWN_TOOL");
      if (input.expectedVersion !== version) throw new Error("CONFIG_STALE");
      async function readVersion() {
        const live = await ports.read();
        return fingerprint(
          parseConnections(file(live.connections)),
          await pluginConfig.read(),
          pluginConfig.schemas(),
        );
      }
      await pluginConfig.confirm(
        changedPlugins,
        nextPlugins,
        version,
        readVersion,
        signal,
      );
      signal?.throwIfAborted();
      if (
        current.connections.some(
          (item) => item.activeJobs || item.activeLeaseIds?.length,
        )
      )
        throw new Error("CONFIG_BUSY");
      const snapshot: ConfigSnapshot = {
        id: `config-${crypto.randomUUID()}`,
        createdAt: new Date().toISOString(),
        connections: structuredClone(current.connections),
        ...pluginConfig.snapshot(plugins),
      };
      const action = {
        action: name,
        requestId: requestId ?? snapshot.id,
        snapshotId: snapshot.id,
        expectedVersion: version,
      } as const;
      function uncertain(
        code: "CONFIG_WRITE_FAILED" | "CONFIG_READBACK_UNCONFIRMED",
      ) {
        const receipt: ConfigActionReceipt = {
          ...action,
          outcome: "uncertain",
          code,
        };
        const message = "写入未能确认，请重新读取配置；原配置快照已保留";
        return {
          status: "uncertain",
          code,
          snapshotId: snapshot.id,
          permission: "L1",
          message,
          receipt,
        };
      }
      if (requestId && ports.loadAction && ports.updateAction) {
        snapshot.actionRecord = {
          requestId,
          inputHash: identity,
          result: uncertain("CONFIG_READBACK_UNCONFIRMED"),
        };
      }
      // Persist the reservation before the mutation. A crash leaves a replayable uncertain result.
      await ports.saveSnapshot(snapshot);
      async function finalize(
        result: { receipt: ConfigActionReceipt; message: string } & Record<
          string,
          unknown
        >,
      ) {
        if (snapshot.actionRecord && ports.updateAction) {
          try {
            await ports.updateAction(snapshot.id, {
              ...snapshot.actionRecord,
              result,
            });
          } catch {
            result = uncertain("CONFIG_READBACK_UNCONFIRMED");
          }
        }
        if (result.receipt.outcome === "committed")
          ports.notify(result.message, snapshot.id, result.receipt);
        else if (result.receipt.outcome === "cancelled")
          ports.notifyCancelled?.(result.receipt);
        else ports.notifyUncertain?.(result.receipt);
        return result;
      }
      if (signal?.aborted) {
        const receipt = {
          ...action,
          outcome: "cancelled",
          code: "CONFIG_CANCELLED",
        } as const;
        return finalize({
          status: receipt.outcome,
          code: receipt.code,
          snapshotId: snapshot.id,
          permission: "L1",
          message: "配置操作已取消，配置未修改。",
          receipt,
        });
      }
      try {
        await pluginConfig.write(changedPlugins, nextPlugins, plugins, {
          diff: connectionDiff,
          write: () => ports.write(next, current),
        });
      } catch {
        return finalize(uncertain("CONFIG_WRITE_FAILED"));
      }
      const wanted = fingerprint(next, nextPlugins, pluginConfig.schemas());
      if ((await readVersion().catch(() => null)) !== wanted)
        return finalize(uncertain("CONFIG_READBACK_UNCONFIRMED"));
      const receipt: ConfigActionReceipt = {
        ...action,
        outcome: "committed",
        version: wanted,
      };
      return finalize({
        status: name === "kk_config_apply" ? "applied" : "restored",
        version: wanted,
        receipt,
        diff,
        snapshotId: snapshot.id,
        permission: configPermission("config.write"),
        message: "已修改，可撤销",
      });
    }
    try {
      const result = mutation
        ? await (queue = queue.then(
            () => (ports.withLock ? ports.withLock(run) : run()),
            () => (ports.withLock ? ports.withLock(run) : run()),
          ))
        : await run();
      return safeConfigToolResult(name as ConfigToolName, result);
    } catch (error) {
      if (error instanceof Error && /^CONFIG_[A-Z_]+$/.test(error.message))
        throw error;
      // eslint-disable-next-line preserve-caught-error -- 故意丢弃原始错误，避免密钥/上游原文外泄
      throw new Error(signal?.aborted ? "CONFIG_CANCELLED" : "CONFIG_FAILED");
    }
  }
  return { execute };
}
