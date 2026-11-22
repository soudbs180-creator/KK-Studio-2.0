import { useState, type ReactNode, type SyntheticEvent } from "react";
import { type ModelProviderProfile } from "../../domain/modelProvider";
import type { ProviderPreset } from "../../domain/providerPresets";
import ProviderApiKeyField from "./ProviderApiKeyField";
import ProviderPresetSelector from "./ProviderPresetSelector";
import UiIcon from "../UiIcon";
import type { CredentialReadState } from "./useProviderCredentialState";
import { providerNeedsKey } from "../../domain/providerProtocol.ts";

/** 官方预设默认收起；空 Base URL 的网关/中转才默认展开。 */
export function shouldExpandCustomRelay(
  preset: Pick<ProviderPreset, "category" | "baseUrl">,
  scope?: "official" | "relay" | "local",
): boolean {
  if (preset.category === "官方") return false;
  if (!preset.baseUrl.trim()) return true;
  return scope === "relay" && preset.category === "网关";
}

export default function ProviderProfileFields({
  profile,
  apiKey,
  hasStoredKey,
  credentialStatus,
  onUpdate,
  onUpdateMany,
  onApiKeyChange,
  onOpenGoogle,
  scope,
  onboarding = false,
  catalog,
  children,
}: {
  profile: ModelProviderProfile;
  apiKey: string;
  hasStoredKey: boolean;
  credentialStatus?: CredentialReadState;
  onUpdate: (field: keyof ModelProviderProfile, value: string) => void;
  onUpdateMany: (patch: Partial<ModelProviderProfile>) => void;
  onApiKeyChange: (value: string) => void;
  onOpenGoogle: () => void;
  scope?: "official" | "relay" | "local";
  onboarding?: boolean;
  catalog?: ReactNode;
  children?: ReactNode;
}) {
  const [customRelayOpen, setCustomRelayOpen] = useState(
    () => !onboarding && !profile.baseUrl.trim(),
  );

  function handleCustomToggle(event: SyntheticEvent<HTMLDetailsElement>): void {
    setCustomRelayOpen(event.currentTarget.open);
  }

  const presets = (
    <ProviderPresetSelector
      localOnly={scope === "local"}
      onOpenGoogle={onOpenGoogle}
      onSelect={(preset) => {
        onUpdateMany({
          name: preset.name,
          baseUrl: preset.baseUrl,
          protocol: preset.wireProtocol ?? "openai-chat",
          authMode: preset.authMode ?? "api-key",
        });
        if (!onboarding)
          setCustomRelayOpen(shouldExpandCustomRelay(preset, scope));
      }}
    />
  );
  const fields = (
    <>
      <label className="settings-field">
        <span>{onboarding ? "服务地址" : "接口地址"}</span>
        <input
          type="url"
          value={profile.baseUrl}
          onChange={(event) => onUpdate("baseUrl", event.target.value)}
          placeholder={
            profile.protocol === "azure-openai"
              ? "https://你的资源.openai.azure.com/openai/v1"
              : "https://api.example.com/v1"
          }
          spellCheck={false}
        />
      </label>
      {providerNeedsKey(profile) && (
        <ProviderApiKeyField
          value={apiKey}
          hasStoredKey={hasStoredKey}
          credentialStatus={credentialStatus}
          onChange={onApiKeyChange}
        />
      )}
      {!providerNeedsKey(profile) && (
        <p className="settings-field-help">
          免密仅用于 localhost、127.0.0.1 或 ::1 的 Chat/Ollama
          服务；原密钥保留。
        </p>
      )}
    </>
  );
  const advanced = (
    <details
      className="settings-usage-guide"
      open={customRelayOpen}
      onToggle={handleCustomToggle}
    >
      <summary>
        {onboarding ? (
          <>
            <span>连接名称与模型</span>
            <UiIcon name="chevron-right" size={16} />
          </>
        ) : (
          <span className="settings-usage-guide-toggle">
            <span className="settings-usage-guide-expand">
              展开连接名称与模型
            </span>
            <span className="settings-usage-guide-collapse">
              收起连接名称与模型
            </span>
          </span>
        )}
      </summary>
      {onboarding && presets}
      <label className="settings-field">
        <span>提供商</span>
        <input
          value={profile.name}
          required
          maxLength={60}
          onChange={(event) => onUpdate("name", event.target.value)}
          placeholder="跟随预设自动填充，一般无需修改"
        />
      </label>
      <label className="settings-field">
        <span>
          {profile.protocol === "azure-openai" ? "部署名称" : "模型名称"}
        </span>
        <input
          value={profile.model}
          maxLength={120}
          onChange={(event) => onUpdate("model", event.target.value)}
          placeholder="连通成功后可从模型目录点选；也可在此手填"
        />
      </label>
      <p className="settings-field-help">
        协议与认证方式已由预设自动填入，无需手动选择。官方预设请优先只填 API Key
        后保存并测试。
      </p>
      {catalog}
    </details>
  );
  return onboarding ? (
    <div className="first-run-provider-editor">
      <div className="provider-connection-editor">
        {fields}
        {children}
      </div>
      {advanced}
    </div>
  ) : (
    <div className="provider-connection-editor">
      {presets}
      {fields}
      {advanced}
      {children}
    </div>
  );
}
