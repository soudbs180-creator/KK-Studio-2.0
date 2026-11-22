import { useEffect, useState, useId } from "react";
import {
  catalogForConnection,
  type ModelKind,
  useModelCatalogPreferences,
} from "../../features/models/index.ts";
import {
  connectionFromModelProfile,
  newModelProfileConnection,
  readProviderConnections,
} from "../../features/creation/index.ts";
import { requiresModelProviderSelection } from "./modelProviderSettingsState";
import type { ProviderConnection } from "../../domain/providerConnections";
import type { ModelProviderProfile } from "../../domain/modelProvider";
import ImageModelCapabilityFields from "./ImageModelCapabilityFields";
import { saveModelCapabilityDeclaration } from "./saveModelCapabilityDeclaration";
import ModelDisplayFields from "./ModelDisplayFields";
import useModelCapabilityDraft from "./useModelCapabilityDraft";
import { fetchAndSaveProviderModels } from "./fetchProviderModels";
import ProviderModelCatalogList from "./ProviderModelCatalogList";

export default function ProviderModelCatalog({
  profile,
  onSelect,
  loading,
  connection: selectedConnection,
}: {
  profile: ModelProviderProfile;
  onSelect: (id: string) => void;
  loading: boolean;
  connection?: ProviderConnection;
}) {
  const customIdInput = useId();
  const selectionRequired = requiresModelProviderSelection(
    profile,
    readProviderConnections(),
  );
  const connection =
    selectedConnection ??
    (selectionRequired
      ? newModelProfileConnection(profile)
      : connectionFromModelProfile(profile));

  const [, setRevision] = useState(0);
  const [fetchingRemote, setFetchingRemote] = useState(false);
  const [newCustomModelId, setNewCustomModelId] = useState("");
  const [catalogFeedback, setCatalogFeedback] = useState("");

  const connectionKey = connection.id || connection.baseUrl || "default";
  const { setEnabled, setDefault, addCustom, merge } =
    useModelCatalogPreferences(connectionKey);

  const modelId = profile.model.trim();
  const rawModels = catalogForConnection({ ...connection, model: modelId });
  const models = merge(rawModels);
  const selected = models.find((m) => m.id === modelId);
  const draft = useModelCapabilityDraft(
    JSON.stringify([
      connection.id,
      connection.baseUrl,
      connection.credentialRef,
      connection.protocol,
      connection.authMode,
      modelId,
    ]),
    selected,
  );
  const { kind, sizes, family, variant, aliases, image } = draft.value;
  const setKind = (kind: ModelKind) => draft.update({ kind });
  const setSizes = (sizes: string) => draft.update({ sizes });
  const setFamily = (family: string) => draft.update({ family });
  const setVariant = (variant: string) => draft.update({ variant });
  const setAliases = (aliases: string) => draft.update({ aliases });
  const setImage = (image: typeof draft.value.image) => draft.update({ image });
  const [status, setStatus] = useState("");

  useEffect(() => {
    const update = () => setRevision((v) => v + 1);
    window.addEventListener("kk:model-provider-changed", update);
    window.addEventListener("kk:model-catalog-prefs-changed", update);
    return () => {
      window.removeEventListener("kk:model-provider-changed", update);
      window.removeEventListener("kk:model-catalog-prefs-changed", update);
    };
  }, []);

  async function handleFetchRemote() {
    if (fetchingRemote || !profile.baseUrl) return;
    setFetchingRemote(true);
    setCatalogFeedback("正在从服务商拉取模型列表…");
    try {
      const res = await fetchAndSaveProviderModels(connection, {
        baseUrl: profile.baseUrl,
        protocol: profile.protocol,
        authMode: profile.authMode,
        credentialRef: connection.credentialRef,
      });
      setCatalogFeedback(res.message);
      if (res.ok && res.models.length > 0 && !modelId)
        onSelect(res.models[0].id);
    } catch (err) {
      setCatalogFeedback(
        err instanceof Error ? err.message : "拉取模型列表失败",
      );
    } finally {
      setFetchingRemote(false);
    }
  }

  function handleAddCustom() {
    const trimmed = newCustomModelId.trim();
    if (!trimmed) return;
    try {
      const added = addCustom({ id: trimmed, kind: "text" });
      onSelect(added.id);
      setNewCustomModelId("");
      setCatalogFeedback(`已添加自定义模型：${added.id}`);
    } catch (err) {
      setCatalogFeedback(err instanceof Error ? err.message : "添加失败");
    }
  }

  function saveModelCapabilities() {
    if (selectionRequired) {
      setStatus("请先选择已登记账号，再保存此模型能力。");
      return;
    }
    try {
      saveModelCapabilityDeclaration(profile, connection, draft.value);
      draft.saved();
      setStatus("已保存此模型参数声明。");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "保存失败");
    }
  }

  return (
    <fieldset
      className="provider-model-catalog inset-grouped-card"
      disabled={selectionRequired}
    >
      {selectionRequired && (
        <p role="status">请先在已登记连接中选择账号，再编辑模型能力。</p>
      )}
      <div className="model-catalog-header">
        <div>
          <h3 className="model-catalog-title">模型目录</h3>
          <p className="model-catalog-subtitle">
            连通测试成功后会自动同步模型列表；勾选启用或设为默认即可。
          </p>
        </div>
      </div>

      {catalogFeedback && (
        <div className="model-catalog-feedback" role="status">
          {catalogFeedback}
        </div>
      )}

      <ProviderModelCatalogList
        models={models}
        modelId={modelId}
        setEnabled={setEnabled}
        setDefault={setDefault}
        onSelect={onSelect}
      />

      <details className="settings-usage-guide">
        <summary>
          <span className="settings-usage-guide-toggle">
            <span className="settings-usage-guide-expand">
              展开高级：手动拉取 / 自定义模型 ID / 参数声明
            </span>
            <span className="settings-usage-guide-collapse">
              收起高级：手动拉取 / 自定义模型 ID / 参数声明
            </span>
          </span>
        </summary>
        <div className="model-custom-add-bar">
          <button
            type="button"
            className="settings-action secondary"
            disabled={fetchingRemote || loading || !profile.baseUrl}
            onClick={() => void handleFetchRemote()}
          >
            {fetchingRemote ? "正在拉取…" : "手动拉取模型列表"}
          </button>
        </div>
        <div className="model-custom-add-bar">
          <label htmlFor={customIdInput} className="custom-add-label">
            添加自定义模型 ID：
          </label>
          <div className="custom-add-input-group">
            <input
              id={customIdInput}
              type="text"
              value={newCustomModelId}
              placeholder="例如 o3-mini、deepseek-ai/DeepSeek-V3"
              onChange={(e) => setNewCustomModelId(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddCustom();
                }
              }}
            />
            <button
              type="button"
              className="settings-action secondary"
              disabled={!newCustomModelId.trim()}
              onClick={handleAddCustom}
            >
              添加
            </button>
          </div>
        </div>
        {selected && (
          <div className="settings-detail-stack model-params-editor">
            <h4 className="settings-detail-label">
              编辑选中模型参数: <code>{selected.id}</code>
            </h4>
            <div className="settings-detail-stack">
              <label className="settings-field">
                <span>模型用途</span>
                <select
                  aria-label="当前模型用途"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as ModelKind)}
                >
                  <option value="text">文本对话 / 深度推理</option>
                  <option value="image">图像生成</option>
                  <option value="video">视频生成</option>
                  <option value="audio">音频合成</option>
                  <option value="unknown">未声明</option>
                </select>
              </label>
              {kind === "audio" && (
                <label className="settings-field">
                  <span>音色目录（JSON）</span>
                  <textarea
                    value={draft.value.voices}
                    rows={3}
                    placeholder={
                      '[{"id":"voice-1","name":"普通话","languages":["中文"],"sampleUrl":"https://example.com/sample.wav"}]'
                    }
                    onChange={(event) =>
                      draft.update({ voices: event.target.value })
                    }
                  />
                </label>
              )}
              {kind === "image" && (
                <label className="settings-field">
                  <span>支持的图片尺寸</span>
                  <input
                    aria-label="支持的图片尺寸"
                    value={sizes}
                    placeholder="例如 1024x1024, 1536x1024"
                    onChange={(e) => setSizes(e.target.value)}
                  />
                </label>
              )}
            </div>
            {kind === "image" && (
              <ImageModelCapabilityFields
                value={image}
                onChange={setImage}
                disabled={loading}
              />
            )}

            <ModelDisplayFields
              family={family}
              variant={variant}
              aliases={aliases}
              setFamily={setFamily}
              setVariant={setVariant}
              setAliases={setAliases}
            />

            <div className="settings-action-group">
              <button
                type="button"
                className="settings-action primary"
                disabled={loading}
                onClick={saveModelCapabilities}
              >
                保存此模型参数声明
              </button>
              {status && (
                <span className="settings-field-help" role="status">
                  {status}
                </span>
              )}
            </div>
          </div>
        )}
      </details>
    </fieldset>
  );
}
