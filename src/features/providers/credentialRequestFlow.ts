import type { ProviderConnection } from "../../domain/providerConnections.ts";

export interface ConnectionTestOutcome {
  ok: boolean;
  modelCount: number;
  code?: string;
}

export interface CredentialVaultPorts {
  readKey(baseUrl: string, credentialRef?: string): Promise<string>;
  writeKey(baseUrl: string, key: string, credentialRef?: string): Promise<void>;
  clearKey(baseUrl: string, credentialRef?: string): Promise<void>;
  testConnection(
    connection: ProviderConnection,
    signal?: AbortSignal,
  ): Promise<ConnectionTestOutcome>;
}

export interface CredentialProbeResult {
  ok: boolean;
  modelCount: number;
  message: string;
}

function endpoint(connection: ProviderConnection): string {
  return connection.baseUrl ?? "";
}

/** Restore whatever was in the vault before a cancelled or failed probe. */
export async function restoreCredentialKey(
  connection: ProviderConnection,
  previousKey: string,
  ports: CredentialVaultPorts,
): Promise<void> {
  if (previousKey)
    await ports.writeKey(
      endpoint(connection),
      previousKey,
      connection.credentialRef,
    );
  else await ports.clearKey(endpoint(connection), connection.credentialRef);
}

async function restoreCredentialKeySafely(
  connection: ProviderConnection,
  previousKey: string,
  ports: CredentialVaultPorts,
): Promise<boolean> {
  try {
    await restoreCredentialKey(connection, previousKey, ports);
    return true;
  } catch {
    return false;
  }
}

/** Explicit "save": the tested key becomes the durable credential. */
export async function commitCredentialKey(
  connection: ProviderConnection,
  key: string,
  ports: CredentialVaultPorts,
): Promise<void> {
  await ports.writeKey(endpoint(connection), key, connection.credentialRef);
}

/**
 * kk_connection_test deliberately reads only saved credentials, so a typed key
 * must reach the vault before probing. A failed probe restores the previous key
 * so cancel/abort never leaves an untested secret behind. The key value itself
 * never enters any return value, event or log.
 */
export async function probeCredentialKey(
  connection: ProviderConnection,
  key: string,
  previousKey: string,
  ports: CredentialVaultPorts,
  signal?: AbortSignal,
): Promise<CredentialProbeResult> {
  if (!key.trim())
    return { ok: false, modelCount: 0, message: "请先填写 API Key。" };
  try {
    await ports.writeKey(endpoint(connection), key, connection.credentialRef);
    const outcome = await ports.testConnection(connection, signal);
    if (outcome.ok)
      return {
        ok: true,
        modelCount: outcome.modelCount,
        message: `已获取 ${outcome.modelCount} 个模型；生成能力仍需实际验证。`,
      };
    const restored = await restoreCredentialKeySafely(
      connection,
      previousKey,
      ports,
    );
    if (!restored)
      return {
        ok: false,
        modelCount: 0,
        message: "连接测试失败，原有密钥未能恢复，请检查系统凭据权限后重试。",
      };
    return {
      ok: false,
      modelCount: 0,
      message:
        outcome.code === "cancelled"
          ? "已取消连接测试。"
          : "连接测试未通过，请检查 API Key 后重试。",
    };
  } catch {
    const restored = await restoreCredentialKeySafely(
      connection,
      previousKey,
      ports,
    );
    return {
      ok: false,
      modelCount: 0,
      message: restored
        ? "连接测试失败，请重试。"
        : "连接测试失败，原有密钥未能恢复，请检查系统凭据权限后重试。",
    };
  }
}
