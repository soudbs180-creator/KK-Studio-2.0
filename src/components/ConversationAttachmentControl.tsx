import { useRef, type ReactNode, type RefObject } from "react";
import UiIcon from "./UiIcon";

export type AttachmentMenu = {
  open: boolean;
  toggle: () => void;
  close: () => void;
  canvasReferencePicker?: ReactNode;
  referenceReplacement?: { disabled: boolean; open: () => void };
};

export default function ConversationAttachmentControl({
  attachmentMenu,
  attachmentBlocked,
  fileInput,
  onAddFiles,
  voiceButtonRef,
  voiceAction,
}: {
  attachmentMenu?: AttachmentMenu;
  attachmentBlocked: boolean;
  fileInput: RefObject<HTMLInputElement>;
  onAddFiles: (files: FileList | null) => void;
  voiceButtonRef: RefObject<HTMLButtonElement>;
  voiceAction?: { disabled: boolean; title?: string; toggle: () => void };
}) {
  const attachButtonRef = useRef<HTMLButtonElement>(null);
  const closeAttachmentMenu = () => {
    attachmentMenu?.close();
    attachButtonRef.current?.focus();
  };
  const replacement = attachmentMenu?.referenceReplacement;
  return (
    <div className="chat-attachment-picker">
      <button
        type="button"
        ref={attachButtonRef}
        className="chat-attachment-trigger"
        aria-label="添加对话素材"
        aria-haspopup={attachmentMenu ? "dialog" : undefined}
        aria-expanded={attachmentMenu?.open}
        disabled={attachmentBlocked}
        title={attachmentBlocked ? "当前不可添加素材" : "添加对话素材"}
        data-kk-action="chat-attach"
        onClick={() => {
          if (attachmentMenu) attachmentMenu.toggle();
          else fileInput.current?.click();
        }}
      >
        <UiIcon name="add" size={20} />
      </button>
      {attachmentMenu?.open && (
        <div
          className="chat-attachment-menu"
          role="dialog"
          aria-label="添加参考来源"
          data-pencil-node="A69JRv"
        >
          <button
            type="button"
            data-pencil-node="XeNPc"
            data-kk-action="chat-reference-local"
            onClick={() => {
              closeAttachmentMenu();
              fileInput.current?.click();
            }}
          >
            选择本地文件
          </button>
          {attachmentMenu.canvasReferencePicker ?? (
            <button
              type="button"
              data-pencil-node="DxEwf"
              disabled
              title="当前画布没有已归档图片"
            >
              从当前画布归档选择
            </button>
          )}
          <button
            type="button"
            data-pencil-node="loGrs"
            data-kk-action="chat-reference-voice"
            disabled={
              voiceAction?.disabled ?? voiceButtonRef.current?.disabled ?? true
            }
            title={voiceAction?.title ?? voiceButtonRef.current?.title}
            onClick={() => {
              closeAttachmentMenu();
              if (voiceAction) voiceAction.toggle();
              else voiceButtonRef.current?.click();
            }}
          >
            语音转文字
          </button>
          {replacement && (
            <button
              type="button"
              data-pencil-node="YxbPZ"
              data-kk-action="chat-reference-replace"
              disabled={replacement.disabled}
              onClick={() => {
                closeAttachmentMenu();
                replacement.open();
              }}
            >
              参考图替换
            </button>
          )}
        </div>
      )}
      <input
        ref={fileInput}
        hidden
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        onChange={(event) => {
          onAddFiles(event.target.files);
          event.currentTarget.value = "";
        }}
      />
    </div>
  );
}
