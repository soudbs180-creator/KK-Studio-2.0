import { agentConnection } from "../../features/agent/index.ts";
import { isTauri } from "@tauri-apps/api/core";
import { useState } from "react";
import type { CreationProject } from "../../features/creation/index.ts";
import {
  formatNamespaceKey,
  type MemoryNamespaceScope,
} from "../../features/memory/index.ts";
import { SettingRow } from "./SettingsControls";
import { Select } from "../ui";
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
  const chatId = activeProject?.activeChatId;
  const { scope, namespace } = memoryScope();
  function memoryScope() {
    const scope =
      (selectedScope === "project" && !activeProject) ||
      (selectedScope === "session" && !chatId)
        ? "global"
        : selectedScope;
    const namespace = formatNamespaceKey(
      scope,
      scope === "project"
        ? activeProject?.id
        : scope === "session"
          ? JSON.stringify([activeProject?.id, chatId])
          : undefined,
    );
    return { scope, namespace };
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
            <h3>已保存记忆</h3>
            <details className="storage-location">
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
          <details className="settings-usage-guide">
            <summary>共享与手动提炼</summary>
            <div className="settings-detail-stack">
              <h3 className="settings-detail-label">共享状态</h3>
              <div className="settings-detail-card">
                <div>
                  <span>存储模式</span>
                  <strong>
                    {mode === "shared"
                      ? "本机共享文件"
                      : sharedReadOnly
                        ? "本机共享文件（浏览器只读）"
                        : mode === "locked"
                          ? "共享目录需重新授权"
                          : isTauri()
                            ? "仅当前数据目录"
                            : "仅本应用（浏览器私有）"}
                  </strong>
                </div>
                <div>
                  <span>记忆条数</span>
                  <strong>{recordCount}</strong>
                </div>
              </div>
              <div className="settings-network-row">
                <div>
                  <h3>共享目录授权</h3>
                  <p>
                    {storageStatus}。桌面端默认使用
                    ~/.kk-memory；指定隔离数据目录时仅使用该目录。浏览器端选择共享目录后可只读参考。
                    浏览器私有记忆会保留，不会自动合并到共享文件。
                    其他应用只有完成该契约接入后才能读取，不会因登录而自动共享。
                  </p>
                </div>
                {!isTauri() && !sharedReadOnly && (
                  <button
                    type="button"
                    className="settings-action secondary"
                    disabled={busy}
                    onClick={() => void authorizeSharedDirectory()}
                  >
                    {mode === "locked"
                      ? "重新授权只读目录"
                      : "授权只读共享目录"}
                  </button>
                )}
                {!isTauri() && (sharedReadOnly || mode === "locked") && (
                  <button
                    type="button"
                    className="settings-action secondary"
                    disabled={busy}
                    onClick={() => void leaveSharedDirectory()}
                  >
                    切回浏览器私有记忆
                  </button>
                )}
              </div>

              <h3 className="settings-detail-label">手动提炼</h3>
              <div className="settings-network-row">
                <div>
                  <h3>让 Codex 提炼记忆</h3>
                  <p>
                    把当前对话中你的稳定偏好交给 Codex 整理成记忆（消耗 Codex
                    账号额度；需要 Codex 已连接）。
                  </p>
                </div>
                <button
                  type="button"
                  className="settings-action"
                  disabled={!codexConnected || extracting || busy || cannotEdit}
                  title={
                    cannotEdit
                      ? "浏览器共享目录只读，请在桌面端提炼记忆"
                      : codexConnected
                        ? undefined
                        : "请先在对话面板连接 Codex 主 Agent"
                  }
                  onClick={() => void extractWithCodex()}
                >
                  {extracting ? "提炼中…" : "让 Codex 提炼记忆"}
                </button>
              </div>
            </div>
          </details>
        </>
      )}
      <details className="settings-usage-guide">
        <summary>本体认证</summary>
        <OntologyCertificationPanel project={activeProject} />
      </details>
    </div>
  );
}
