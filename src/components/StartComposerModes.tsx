import { homeModelSelection } from "../domain/modelSelection";
import { codexHomeValidation } from "../features/agent/index.ts";
import {
  canSubmitGeneration,
  getDisabledReason,
  getGenerationUiState,
} from "../domain/uiGovernance";
import type { CreationDraft } from "../features/creation/index.ts";
import { isRequirementSheet } from "../features/creation/index.ts";
import UiIcon from "./UiIcon";

export function StartModePicker({
  draft,
  open,
  onToggle,
  onSelect,
}: {
  draft: CreationDraft;
  open: boolean;
  onToggle: () => void;
  onSelect: (mode: "auto" | "ask") => void;
}) {
  return (
    <div className="start-mode-picker">
      <button
        type="button"
        className="start-mode-button"
        aria-label={`当前模式：${draft.approvalMode === "ask" ? "询问" : "自动"}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={onToggle}
      >
        {draft.approvalMode === "ask" ? "询问" : "自动"}{" "}
        <UiIcon name="chevron-down" size={12} />
      </button>
      {open && (
        <div className="start-mode-popover" role="menu">
          {(["auto", "ask"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="menuitemradio"
              aria-checked={draft.approvalMode === value}
              onClick={() => onSelect(value)}
            >
              {value === "auto" ? "自动" : "询问"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function StartApproval({
  onConfirm,
  onCancel,
}: {
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="start-approval" role="group" aria-label="确认创建项目">
      <span>将使用当前模型创建独立项目并提交任务。</span>
      <button type="button" onClick={onConfirm}>
        确认创建
      </button>
      <button type="button" onClick={onCancel}>
        取消
      </button>
    </div>
  );
}

export function StartComposerFeedback({
  reason,
  countInvalid,
  onResetCount,
  onConfigure,
  pending,
  onConfirm,
  onCancel,
}: {
  reason?: string | null;
  countInvalid: boolean;
  onResetCount: () => void;
  onConfigure?: () => void;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <>
      {reason && (
        <div className="start-composer-feedback" role="status">
          <span id="start-submit-reason">{reason}</span>
          {countInvalid && (
            <button type="button" onClick={onResetCount}>
              改为生成 1 张
            </button>
          )}
          {onConfigure && (
            <button type="button" onClick={onConfigure}>
              前往模型设置
            </button>
          )}
        </div>
      )}
      {pending && <StartApproval onConfirm={onConfirm} onCancel={onCancel} />}
    </>
  );
}

export function homeGenerationGate({
  draft,
  usesCodex,
  selection,
  modelConfigured,
  readingFiles,
  submitting,
  attachmentError,
}: {
  draft: CreationDraft;
  usesCodex: boolean;
  selection: ReturnType<typeof homeModelSelection>;
  modelConfigured: boolean;
  readingFiles: number;
  submitting: boolean;
  attachmentError: string | null;
}) {
  const serviceReady =
    usesCodex || Boolean(selection.connectionId) || modelConfigured;
  const uiState = getGenerationUiState({
    prompt:
      draft.prompt.trim() ||
      (draft.attachments.some(isRequirementSheet) ? "需求表" : ""),
    inputValid: !readingFiles,
    modelConfigured: serviceReady,
    quotaAvailable: true,
    online: typeof navigator === "undefined" ? true : navigator.onLine,
    serviceConfigured: serviceReady,
  });
  const { privacy: privacyReason, count: countReason } = codexHomeValidation(
    draft,
    selection,
  );
  return {
    uiState,
    countReason,
    submitDisabled:
      submitting ||
      Boolean(attachmentError) ||
      Boolean(privacyReason) ||
      Boolean(countReason) ||
      !canSubmitGeneration(uiState),
    disabledReason:
      attachmentError ??
      privacyReason ??
      countReason ??
      getDisabledReason(uiState),
  };
}
