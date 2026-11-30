import { useId, useState, type FormEvent } from "react";
import {
  MEMORY_CONTENT_MAX_LENGTH,
  type MemoryNamespaceScope,
  type MemoryType,
} from "../../features/memory/index.ts";
import { Button, ModalDialog, Select, Textarea } from "../ui";

export default function MemoryCreateDialog({
  initialScope,
  hasProject,
  hasSession,
  onClose,
  onSave,
}: {
  initialScope: MemoryNamespaceScope;
  hasProject: boolean;
  hasSession: boolean;
  onClose: () => void;
  onSave: (
    scope: MemoryNamespaceScope,
    type: MemoryType,
    content: string,
  ) => Promise<boolean>;
}) {
  const formId = useId();
  const [scope, setScope] = useState(initialScope);
  const [type, setType] = useState<MemoryType>("user_preference");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const scopeUnavailable =
    (scope === "project" && !hasProject) ||
    (scope === "session" && !hasSession);
  function close() {
    if (!saving) onClose();
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || scopeUnavailable || !content.trim()) return;
    setSaving(true);
    setError("");
    try {
      if (await onSave(scope, type, content)) onClose();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "保存记忆失败，请重试。",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <ModalDialog
      isOpen
      title="新建记忆"
      className="memory-create-dialog"
      onClose={close}
      footer={
        <>
          <Button
            heightTier="44px"
            type="button"
            onClick={close}
            disabled={saving}
          >
            取消
          </Button>
          <Button
            heightTier="44px"
            variant="primary"
            type="submit"
            form={formId}
            disabled={scopeUnavailable || !content.trim()}
            isLoading={saving}
          >
            新建
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="memory-create-form"
        data-pencil-node="arKp0"
        onSubmit={submit}
      >
        <div className="memory-create-fields">
          <div>
            <label htmlFor={formId + "-scope"}>作用域</label>
            <Select
              id={formId + "-scope"}
              aria-label="作用域"
              selectHeight="40px"
              value={scope}
              onChange={setScope}
              disabled={saving}
              options={[
                { value: "global", label: "用户（跨项目）" },
                { value: "project", label: "当前项目", disabled: !hasProject },
                { value: "session", label: "当前会话", disabled: !hasSession },
              ]}
            />
          </div>
          <div>
            <label htmlFor={formId + "-type"}>类型</label>
            <Select
              id={formId + "-type"}
              aria-label="类型"
              selectHeight="40px"
              value={type}
              onChange={setType}
              disabled={saving}
              options={[
                { value: "user_preference", label: "偏好" },
                { value: "user_habit", label: "习惯" },
                { value: "user_constraint", label: "约束" },
                { value: "user_profile", label: "画像" },
              ]}
            />
          </div>
        </div>
        <div className="memory-create-label">
          <label htmlFor={formId + "-content"}>记忆内容</label>
          <span id={formId + "-count"}>
            {content.length} / {MEMORY_CONTENT_MAX_LENGTH}
          </span>
        </div>
        <Textarea
          id={formId + "-content"}
          maxLength={MEMORY_CONTENT_MAX_LENGTH}
          rows={5}
          value={content}
          disabled={saving}
          aria-describedby={formId + "-count " + formId + "-privacy"}
          onChange={(event) => setContent(event.target.value)}
          placeholder="写下一条稳定的偏好、习惯或约束…"
        />
        <p id={formId + "-privacy"}>
          仅保存确认的记忆内容。请勿记录密钥或密码。
        </p>
        {error && <p role="alert">{error}</p>}
      </form>
    </ModalDialog>
  );
}
