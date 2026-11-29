import { useState } from "react";
import { Button } from "../ui/Button.tsx";
import { Textarea } from "../ui/Input.tsx";
import {
  MEMORY_CONTENT_MAX_LENGTH,
  type MemoryRecord,
} from "../../features/memory/index.ts";
import { confirmAction } from "../../runtime/confirmAction";

const TYPE_LABELS: Record<string, string> = {
  user_profile: "用户画像",
  user_preference: "用户偏好",
  user_habit: "使用习惯",
  user_constraint: "用户约束",
};

const SOURCE_LABELS: Record<string, string> = {
  auto_rule: "自动学习",
  manual_codex: "Codex 提炼",
  manual_user: "手动添加",
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso.slice(0, 10);
  }
  return date.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

function formatOrigin(record: MemoryRecord): string {
  const reference = [
    record.sourceProjectId && `项目 ${record.sourceProjectId}`,
    record.sourceThreadId && `对话 ${record.sourceThreadId}`,
    record.sourceTurnId && `轮次 ${record.sourceTurnId}`,
  ]
    .filter(Boolean)
    .join(" / ");
  if (record.provenance === "turn_receipt") return reference;
  if (record.provenance === "manual_event") return reference || "本地手动添加";
  return reference ? `${reference}（历史记录）` : "历史记录，来源未知";
}

export default function MemoryRecordsList({
  records,
  busy,
  cannotEdit,
  onUpdate,
  onRemove,
  onRestore,
}: {
  records: MemoryRecord[];
  busy: boolean;
  cannotEdit: boolean;
  onUpdate: (
    id: string,
    content: string,
    expectedFingerprint: string,
  ) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
  onRestore: (id: string) => Promise<boolean>;
}) {
  const [draft, setDraft] =
    useState<Pick<MemoryRecord, "id" | "content" | "fingerprint">>();
  return (
    <div className="settings-memory-list">
      {records.map((record) => {
        const editing =
          !cannotEdit && !record.deletedAt && draft?.id === record.id;
        const label = record.content.slice(0, 20);
        return (
          <div className="settings-memory-item" key={record.id}>
            <div className="settings-memory-content">
              {!editing && (
                <strong>
                  {record.deletedAt
                    ? `已删除 · ${record.content}`
                    : record.content}
                </strong>
              )}
              <span>
                {TYPE_LABELS[record.memoryType]} ·{" "}
                {SOURCE_LABELS[record.source]} · {formatDate(record.createdAt)}
              </span>
              <span>来源：{formatOrigin(record)}</span>
            </div>
            {editing && (
              <Textarea
                aria-label="记忆内容"
                autoFocus
                disabled={busy}
                maxLength={MEMORY_CONTENT_MAX_LENGTH}
                value={draft.content}
                onChange={(event) =>
                  setDraft({ ...draft, content: event.currentTarget.value })
                }
              />
            )}
            <div className="settings-memory-actions">
              {editing ? (
                <>
                  <Button
                    isPill
                    disabled={busy}
                    onClick={() => setDraft(undefined)}
                  >
                    取消
                  </Button>
                  <Button
                    isPill
                    variant="primary"
                    disabled={busy || !draft.content.trim()}
                    onClick={async () => {
                      if (
                        await onUpdate(
                          record.id,
                          draft.content,
                          draft.fingerprint,
                        )
                      )
                        setDraft(undefined);
                    }}
                  >
                    保存
                  </Button>
                </>
              ) : record.deletedAt ? (
                <Button
                  isPill
                  aria-label={`恢复记忆：${label}`}
                  disabled={busy || cannotEdit}
                  onClick={() => void onRestore(record.id)}
                >
                  恢复
                </Button>
              ) : (
                <>
                  <Button
                    isPill
                    aria-label={`编辑记忆：${label}`}
                    disabled={busy || cannotEdit || !!draft}
                    onClick={() => setDraft(record)}
                  >
                    编辑
                  </Button>
                  <Button
                    isPill
                    variant="danger"
                    aria-label={`删除记忆：${label}`}
                    disabled={busy || cannotEdit}
                    onClick={async () => {
                      if (
                        await confirmAction(
                          "删除后这条记忆将停止用于对话，你仍可在列表恢复。",
                        )
                      )
                        void onRemove(record.id);
                    }}
                  >
                    删除
                  </Button>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function MemoryRecordActions({
  disabled,
  globalScope,
  clearAll,
  resetIdentity,
}: {
  disabled: boolean;
  globalScope: boolean;
  clearAll: () => void;
  resetIdentity: () => void;
}) {
  return (
    <div className="settings-network-actions">
      <button
        type="button"
        className="settings-action secondary"
        disabled={disabled}
        onClick={async () => {
          if (
            await confirmAction(
              "确认清空当前范围的全部记忆？其他范围不会删除。",
            )
          )
            void clearAll();
        }}
      >
        清空全部记忆
      </button>
      <button
        type="button"
        className="settings-action secondary"
        disabled={disabled}
        onClick={async () => {
          if (
            await confirmAction(
              globalScope
                ? "确认重置当前记忆？桌面端会保留旧文件备份；浏览器私有记忆没有文件级备份。"
                : "确认重置当前范围的记忆？其他范围不会删除。",
            )
          )
            void resetIdentity();
        }}
      >
        重置共享文件
      </button>
    </div>
  );
}
