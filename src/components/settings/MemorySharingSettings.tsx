import { isTauri } from "@tauri-apps/api/core";
import type { MemoryStorage } from "../../features/memory/index.ts";

export default function MemorySharingSettings({
  mode,
  storageStatus,
  recordCount,
  busy,
  extracting,
  codexConnected,
  authorizeSharedDirectory,
  leaveSharedDirectory,
  extractWithCodex,
}: {
  mode: Awaited<ReturnType<MemoryStorage["mode"]>>;
  storageStatus: string;
  recordCount: number;
  busy: boolean;
  extracting: boolean;
  codexConnected: boolean;
  authorizeSharedDirectory: () => Promise<void>;
  leaveSharedDirectory: () => Promise<void>;
  extractWithCodex: () => Promise<void>;
}) {
  const sharedReadOnly = mode === "shared-readonly";
  const cannotEdit = sharedReadOnly || mode === "locked";
  return (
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
              {mode === "locked" ? "重新授权只读目录" : "授权只读共享目录"}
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
  );
}
