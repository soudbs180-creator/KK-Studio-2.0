import { useCallback, useEffect, useRef, useState } from "react";
import {
  deleteApiKey,
  loadApiKey,
  saveApiKey,
} from "../../features/creation/index.ts";
import {
  commitCredentialKey,
  CONFIG_CREDENTIAL_EVENT,
  createBrowserConfigToolHost,
  probeCredentialKey,
  restoreCredentialKey,
  type ConfigCredentialRequest,
  type ConnectionTestOutcome,
  type CredentialVaultPorts,
} from "../../features/providers/index.ts";
import { ModalDialog } from "../ui/ModalDialog.tsx";
import ProviderApiKeyField from "./ProviderApiKeyField.tsx";
import ProviderConnectionStatus from "./ProviderConnectionStatus.tsx";
import ProviderSettingsActions from "./ProviderSettingsActions.tsx";
import type { CredentialReadState } from "./useProviderCredentialState.ts";

type StatusKind =
  "idle" | "loading" | "success" | "error" | "cancelled" | "offline";

const IDLE_MESSAGE =
  "填写 API Key 后测试连接；测试通过并保存后，会自动继续刚才的操作。";

/** Reuses the 1.1 kk_connection_test tool; the key never leaves the vault path. */
const vaultPorts: CredentialVaultPorts = {
  readKey: (baseUrl, credentialRef) => loadApiKey(baseUrl, credentialRef),
  writeKey: (baseUrl, key, credentialRef) =>
    saveApiKey(baseUrl, key, credentialRef),
  clearKey: (baseUrl, credentialRef) => deleteApiKey(baseUrl, credentialRef),
  testConnection: async (connection, signal) => {
    const result = await createBrowserConfigToolHost().execute(
      "kk_connection_test",
      { connectionId: connection.id },
      signal,
    );
    return {
      ok: result.ok === true,
      modelCount: typeof result.modelCount === "number" ? result.modelCount : 0,
      code: typeof result.code === "string" ? result.code : undefined,
    } satisfies ConnectionTestOutcome;
  },
};

/**
 * Global owner of the 1.1 `kk:credential-request` event. Without preventDefault
 * the request fails closed, so a missing dialog can never pretend a key exists.
 */
export default function CredentialRequestDialog() {
  const [request, setRequest] = useState<ConfigCredentialRequest | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [credentialStatus, setCredentialStatus] =
    useState<CredentialReadState>("loading");
  const [status, setStatus] = useState<{
    kind: StatusKind;
    message: string;
  }>({ kind: "idle", message: IDLE_MESSAGE });
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tested, setTested] = useState(false);
  const previousKey = useRef("");
  const previousKeyRead = useRef<Promise<void>>(Promise.resolve());
  const previousKeyReadFailed = useRef(false);
  const testController = useRef<AbortController | null>(null);
  const active = useRef<ConfigCredentialRequest | null>(null);

  const finish = useCallback(
    async (
      detail: ConfigCredentialRequest,
      outcome: "provided" | "cancelled",
    ) => {
      if (active.current !== detail) return;
      testController.current?.abort();
      testController.current = null;
      try {
        if (outcome === "cancelled") {
          await previousKeyRead.current;
          if (!previousKeyReadFailed.current)
            await restoreCredentialKey(
              detail.connection,
              previousKey.current,
              vaultPorts,
            );
        }
      } catch (restoreError) {
        void restoreError;
        setTested(false);
        setTesting(false);
        setSaving(false);
        setStatus({
          kind: "error",
          message: "无法恢复原有密钥，请检查系统凭据权限后重试。",
        });
        return;
      }
      previousKey.current = "";
      previousKeyRead.current = Promise.resolve();
      previousKeyReadFailed.current = false;
      setApiKey("");
      setTested(false);
      setTesting(false);
      setSaving(false);
      setRequest(null);
      active.current = null;
      detail.respond(outcome);
    },
    [],
  );

  useEffect(() => {
    const onCredentialRequest = (event: Event) => {
      const detail = (event as CustomEvent<ConfigCredentialRequest>).detail;
      if (!detail?.connection?.id || active.current) return;
      event.preventDefault();
      active.current = detail;
      previousKey.current = "";
      setRequest(detail);
      setApiKey("");
      setTested(false);
      setTesting(false);
      setSaving(false);
      setCredentialStatus("loading");
      setStatus({ kind: "idle", message: IDLE_MESSAGE });
      previousKeyReadFailed.current = false;
      previousKeyRead.current = loadApiKey(
        detail.connection.baseUrl ?? "",
        detail.credentialRef,
      )
        .then((value) => {
          previousKey.current = value ?? "";
          if (active.current === detail)
            setCredentialStatus(value ? "saved" : "missing");
        })
        .catch(() => {
          previousKeyReadFailed.current = true;
          if (active.current === detail) setCredentialStatus("error");
        });
      void detail.settled.then((outcome) => {
        if (active.current === detail) void finish(detail, outcome);
      });
    };
    window.addEventListener(CONFIG_CREDENTIAL_EVENT, onCredentialRequest);
    return () =>
      window.removeEventListener(CONFIG_CREDENTIAL_EVENT, onCredentialRequest);
  }, [finish]);

  async function onTest(): Promise<void> {
    if (!request || testing || saving) return;
    if (credentialStatus === "loading" || credentialStatus === "error") {
      setStatus({
        kind: "error",
        message: "无法确认原有密钥状态，请关闭后重试。",
      });
      return;
    }
    const controller = new AbortController();
    testController.current = controller;
    setTesting(true);
    setTested(false);
    setStatus({ kind: "loading", message: "正在请求模型列表…" });
    const result = await probeCredentialKey(
      request.connection,
      apiKey,
      previousKey.current,
      vaultPorts,
      controller.signal,
    );
    if (active.current !== request) return;
    testController.current = null;
    setTesting(false);
    setTested(result.ok);
    setStatus({
      kind: controller.signal.aborted
        ? "cancelled"
        : result.ok
          ? "success"
          : "error",
      message: controller.signal.aborted ? "已取消连接测试。" : result.message,
    });
    if (result.ok) setCredentialStatus("saved");
  }

  async function onSave(): Promise<void> {
    if (!request || saving || testing) return;
    if (!tested) {
      setStatus({
        kind: "error",
        message: "请先测试连接并刷新模型，通过后再保存。",
      });
      return;
    }
    setSaving(true);
    try {
      await commitCredentialKey(request.connection, apiKey, vaultPorts);
      if (active.current !== request) return;
      setStatus({
        kind: "success",
        message: "连接信息已保存，正在继续刚才的操作…",
      });
      await finish(request, "provided");
    } catch {
      if (active.current === request) {
        setSaving(false);
        setStatus({
          kind: "error",
          message:
            "无法保存连接信息或系统凭据，原密钥和草稿已保留；请检查权限后重试。",
        });
      }
    }
  }

  function onCancel(): void {
    if (request) void finish(request, "cancelled");
  }

  if (!request) return null;
  const displayName =
    request.connection.displayName?.trim() ||
    request.connection.provider ||
    request.connectionId;

  return (
    <ModalDialog
      isOpen
      title="需要 API Key"
      onClose={onCancel}
      closeOnBackdropClick={false}
      size="md"
      footer={
        <ProviderSettingsActions
          saving={saving || testing}
          hasKey={false}
          testing={testing}
          onSave={() => void onSave()}
          onClear={() => {
            setApiKey("");
            setTested(false);
            setStatus({ kind: "idle", message: IDLE_MESSAGE });
          }}
          onTest={() => void onTest()}
          onCancel={() => testController.current?.abort()}
        />
      }
    >
      <p className="settings-field-help">
        使用「{displayName}」需要 API
        Key。填写并测试通过后，会自动继续刚才的操作。
      </p>
      <ProviderApiKeyField
        value={apiKey}
        hasStoredKey={credentialStatus === "saved"}
        credentialStatus={credentialStatus}
        onChange={(value) => {
          setApiKey(value);
          setTested(false);
          setStatus({ kind: "idle", message: IDLE_MESSAGE });
        }}
      />
      <ProviderConnectionStatus kind={status.kind} message={status.message} />
    </ModalDialog>
  );
}
