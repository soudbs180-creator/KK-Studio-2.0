import { agentConnection } from "../../features/agent/index.ts";
import { useState } from "react";
import type { CreationProject } from "../../features/creation/index.ts";
import {
  formatNamespaceKey,
  type MemoryNamespaceScope,
} from "../../features/memory/index.ts";
import { SettingRow } from "./SettingsControls";
import { Button, Select } from "../ui";
import MemoryCreateDialog from "./MemoryCreateDialog";
import MemorySharingSettings from "./MemorySharingSettings";
import MemoryRecordsList, { MemoryRecordActions } from "./MemoryRecordsList";
import OntologyCertificationPanel from "./OntologyCertificationPanel";
import VisualDnaSettingsEntry from "./VisualDnaSettingsEntry";
import { useMemory } from "../../features/memory/index.ts";
export default function MemorySettingsSection({
  onFeedback,
  activeProject,
}: {
  onFeedback: (message: string) => void;
  activeProject?: CreationProject;
}) {
  const [selectedScope, setSelectedScope] =
    useState<MemoryNamespaceScope>("global");
  const [createOpen, setCreateOpen] = useState(false);
  const [showRecords, setShowRecords] = useState(false);
  const chatId = activeProject?.activeChatId;
  const { scope, namespace } = memoryScope();
  function memoryScope() {
    const scope =
      (selectedScope === "project" && !activeProject) ||
      (selectedScope === "session" && !chatId)
        ? "global"
        : selectedScope;
    return { scope, namespace: namespaceFor(scope) };
  }
  function namespaceFor(scope: MemoryNamespaceScope) {
    return formatNamespaceKey(
      scope,
      scope === "project"
        ? activeProject?.id
        : scope === "session"
          ? JSON.stringify([activeProject?.id, chatId])
          : undefined,
    );
  }
  const {
    enabled,
    store,
    mode,
    storageStatus,
    loadError,
    settingsError,
    loading,
    extracting,
    busy,
    codexConnected,
    toggle,
    createRecord,
    updateRecord,
    removeRecord,
    restoreRecord,
    clearAll,
    resetIdentity,
    authorizeSharedDirectory,
    leaveSharedDirectory,
    extractWithCodex,
    refresh,
  } = useMemory(onFeedback, agentConnection, {
    namespace,
    projectId: activeProject?.id,
    activeChat: chatId ? activeProject?.chats?.[chatId] : null,
  });
  const records = store?.records ?? [];
  const recordCount = records.filter((record) => !record.deletedAt).length;
  const sharedReadOnly = mode === "shared-readonly";
  const scopeReason = !enabled
    ? "开启「允许使用记忆」后可选择范围。"
    : busy || extracting
      ? "当前记忆操作完成后可切换范围。"
      : undefined;
  const cannotEdit = sharedReadOnly || mode === "locked";

  function renderRecords() {
    return (
      <>
        {loading ? (
          <div className="settings-empty-state">
            <strong>读取中…</strong>
            <p>正在读取本地记忆。</p>
          </div>
        ) : loadError ? (
          <div className="settings-empty-state" role="alert">
            <strong>{loadError}</strong>
            <p>请检查共享目录授权或文件格式；当前未覆盖原数据。</p>
            <button
              type="button"
              className="settings-action secondary"
              onClick={() => void refresh()}
            >
              重新读取
            </button>
          </div>
        ) : recordCount === 0 ? (
          <div className="settings-empty-state">
            <strong>暂无记忆</strong>
            <p>
              {cannotEdit
                ? "当前共享文件暂无记忆；浏览器只读模式不会自动写入。"
                : scope === "global"
                  ? '开启记忆后，对话中表达偏好（如"以后请用…"、"不要…"）会被自动记录到这里。'
                  : "当前范围暂无记忆；使用「让 Codex 提炼记忆」保存到此范围。"}
            </p>
          </div>
        ) : null}
        {!loading && !loadError && records.length > 0 && (
          <>
            <MemoryRecordsList
              key={`${namespace}:${mode}`}
              records={records}
              busy={busy}
              cannotEdit={cannotEdit}
              onUpdate={updateRecord}
              onRemove={removeRecord}
              onRestore={restoreRecord}
            />
            <MemoryRecordActions
              disabled={busy || cannotEdit}
              globalScope={scope === "global"}
              clearAll={clearAll}
              resetIdentity={resetIdentity}
            />
          </>
        )}
      </>
    );
  }
  return (
    <div
      className="pen-settings-groups settings-memory-section"
      data-pencil-node="zfaxe"
    >
      <section className="pen-settings-group" data-pencil-node="SyzG7">
        <h3>记忆偏好</h3>
        <SettingRow
          id="memory-enabled"
          title="允许使用记忆"
          description="开启后，Codex 会学习稳定偏好，相关片段会随请求发送给所选模型。"
        >
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            className="settings-toggle"
            aria-label="记忆服务开关"
            aria-describedby="memory-enabled-description"
            onClick={() => void toggle(!enabled)}
          >
            <span aria-hidden="true" />
          </button>
        </SettingRow>
        <SettingRow
          className="settings-memory-scope"
          id="memory-scope"
          title="记忆范围"
          description={scopeReason ?? "全局、项目与会话的记忆分别管理。"}
        >
          <Select
            aria-label="记忆范围"
            value={scope}
            onChange={setSelectedScope}
            disabled={Boolean(scopeReason)}
            aria-describedby="memory-scope-description"
            options={[
              { value: "global", label: "全局" },
              {
                value: "project",
                label: "当前项目",
                disabled: !activeProject,
              },
              { value: "session", label: "当前会话", disabled: !chatId },
            ]}
          />
        </SettingRow>
        {sharedReadOnly && (
          <p className="settings-network-activity">
            浏览器共享视图只读，请在桌面版编辑。
          </p>
        )}
      </section>
      <p role="alert" hidden={!settingsError}>
        {settingsError}
      </p>
      <VisualDnaSettingsEntry project={activeProject} />
      {enabled && (
        <>
          <section className="pen-settings-group">
            <div className="memory-settings-heading">
              <h3>已保存记忆</h3>
              <Button
                type="button"
                heightTier="44px"
                prefixIcon="add"
                data-kk-action="memory.create"
                disabled={
                  cannotEdit ||
                  busy ||
                  extracting ||
                  loading ||
                  Boolean(loadError)
                }
                onClick={() => setCreateOpen(true)}
              >
                新建记忆
              </Button>
            </div>
            <details
              className="storage-location"
              open={showRecords}
              onToggle={(event) => setShowRecords(event.currentTarget.open)}
            >
              <summary className="package-setting-row">
                <span>
                  <strong>记忆列表</strong>
                  <small>查看、编辑或删除当前范围的记忆。</small>
                </span>
                <span className="settings-action secondary">管理记忆</span>
              </summary>
              {renderRecords()}
            </details>
          </section>
          {createOpen && (
            <MemoryCreateDialog
              initialScope={scope}
              hasProject={Boolean(activeProject)}
              hasSession={Boolean(chatId)}
              onClose={() => setCreateOpen(false)}
              onSave={async (nextScope, type, content) => {
                const saved = await createRecord(
                  content,
                  type,
                  namespaceFor(nextScope),
                );
                if (saved) {
                  setSelectedScope(nextScope);
                  setShowRecords(true);
                  onFeedback("已新建记忆。");
                }
                return saved;
              }}
            />
          )}
          <MemorySharingSettings
            mode={mode}
            storageStatus={storageStatus}
            recordCount={recordCount}
            busy={busy}
            extracting={extracting}
            codexConnected={codexConnected}
            authorizeSharedDirectory={authorizeSharedDirectory}
            leaveSharedDirectory={leaveSharedDirectory}
            extractWithCodex={extractWithCodex}
          />
        </>
      )}
      <details className="settings-usage-guide">
        <summary>本体认证</summary>
        <OntologyCertificationPanel project={activeProject} />
      </details>
    </div>
  );
}
