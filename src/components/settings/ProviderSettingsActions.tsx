import ProviderConnectionStatus from "./ProviderConnectionStatus";
import ProviderCredentialStatus from "./ProviderCredentialStatus";
import type { ConnectionState } from "./modelProviderSettingsState";
import type { CredentialReadState } from "./useProviderCredentialState";

export default function ProviderSettingsActions({
  saving,
  hasKey,
  testing,
  onSave,
  onClear,
  onTest,
  onCancel,
  onboarding = false,
  connection,
  credential,
}: {
  saving: boolean;
  hasKey: boolean;
  testing: boolean;
  onSave: () => void;
  onClear: () => void;
  onTest: () => void;
  onCancel: () => void;
  onboarding?: boolean;
  connection?: ConnectionState;
  credential?: { status: CredentialReadState; onRetry: () => void };
}) {
  const save = (
    <button
      type="button"
      className="settings-action"
      onClick={onSave}
      disabled={saving}
    >
      保存连接
    </button>
  );
  return (
    <>
      {connection && <ProviderConnectionStatus {...connection} />}
      {credential && <ProviderCredentialStatus {...credential} />}
      <div className="settings-action-group">
        {!onboarding && save}
        {hasKey && (
          <button
            type="button"
            className="settings-action secondary"
            onClick={onClear}
            disabled={saving}
          >
            清除密钥
          </button>
        )}
        {testing ? (
          <button
            type="button"
            className="settings-action secondary"
            onClick={onCancel}
          >
            取消测试
          </button>
        ) : (
          <button
            type="button"
            className="settings-action secondary"
            onClick={onTest}
            disabled={saving}
          >
            测试连接并刷新模型
          </button>
        )}
        {onboarding && save}
      </div>
    </>
  );
}
