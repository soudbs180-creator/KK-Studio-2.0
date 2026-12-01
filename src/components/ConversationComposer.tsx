import { isTauri } from "@tauri-apps/api/core";
import { ExtensionSlot } from "../features/extensions/index.ts";
import {
  useState,
  useEffect,
  useRef,
  useSyncExternalStore,
  type RefObject,
  type ReactNode,
} from "react";

function useCompactChatComposer() {
  return useSyncExternalStore(
    (onStoreChange) => {
      const media = window.matchMedia("(max-width: 47.9375rem)");
      const observer = new MutationObserver(onStoreChange);
      observer.observe(document.body, {
        subtree: true,
        attributes: true,
        attributeFilter: ["class"],
      });
      media.addEventListener("change", onStoreChange);
      return () => {
        media.removeEventListener("change", onStoreChange);
        observer.disconnect();
      };
    },
    () =>
      window.matchMedia("(max-width: 47.9375rem)").matches &&
      Boolean(document.querySelector(".workspace.chat-mobile")),
    () => false,
  );
}
import StartAttachmentList from "./StartAttachmentList";
import TokenizedComposerInput from "./composer/TokenizedComposerInput.tsx";
import type { CanvasReferenceSlot } from "../domain/canvasItems.ts";
import ConversationActions from "./ConversationActions";
import ModelVariantControl from "./ModelVariantControl";
import { useComposerMenus } from "./useComposerMenus";
import type { CreationDraft } from "../features/creation/index.ts";
import type { ModelSelection } from "../features/models/index.ts";
import type { SkillRecord } from "../features/skills/index.ts";

export default function ConversationComposer({
  variant = "direct",
  input,
  onInputChange,
  onAttachmentRoleChange,
  onSubmitMessage,
  disabled,
  modelDisabled = disabled,
  submitDisabled,
  attachmentDisabled,
  placeholder,
  composerDraft,
  onRemoveAttachment,
  fileInput,
  onAddFiles,
  readingFiles,
  canvasReferencePicker,
  referenceReplacement,
  onStatus,
  currentModel,
  renderModelControl,
  modelOptions = [],
  modelSelection,
  onSelectModel,
  onOpen,
  skills,
  onApplySkill,
  approvalMode,
  onSelectMode,
  voiceEnabled,
  onVoiceChange,
  onVoiceStatus,
  voiceSessionKey,
}: {
  variant?: "direct" | "agent";
  input: string;
  onInputChange: (value: string) => void;
  onAttachmentRoleChange?: (id: string, slot: CanvasReferenceSlot) => void;
  onSubmitMessage: (message: string) => Promise<void>;
  disabled: boolean;
  modelDisabled?: boolean;
  submitDisabled?: boolean;
  attachmentDisabled?: boolean;
  placeholder: string;
  composerDraft?: CreationDraft;
  onRemoveAttachment: (id: string) => void;
  fileInput: RefObject<HTMLInputElement>;
  onAddFiles: (files: FileList | null) => void;
  readingFiles: number;
  canvasReferencePicker?: ReactNode;
  referenceReplacement?: { disabled: boolean; open: () => void };
  onStatus: (status: string) => void;
  currentModel?: string;
  renderModelControl?: (
    open: boolean,
    onToggle: () => void,
    onClose: () => void,
  ) => ReactNode;
  modelOptions?: string[];
  modelSelection?: ModelSelection;
  onSelectModel: (model: string, selection?: ModelSelection) => void;
  onOpen: (id: string) => void;
  skills?: SkillRecord[];
  onApplySkill?: (record: SkillRecord) => string | Promise<string>;
  approvalMode: "auto" | "ask";
  onSelectMode: (value: "auto" | "ask") => void;
  voiceEnabled: boolean;
  onVoiceChange: (value: string) => void;
  onVoiceStatus: (status: string) => void;
  voiceSessionKey: string;
}) {
  const actionsRef = useRef<HTMLDivElement>(null);
  const modeMenuRef = useRef<HTMLDivElement>(null);
  const compactChat = useCompactChatComposer();
  const desktopComposer = isTauri() && !compactChat;
  const {
    addMenuOpen,
    modelMenuOpen,
    skillMenuOpen,
    pluginMenuOpen,
    modeMenuOpen,
    toggleMenu,
    closeMenus,
  } = useComposerMenus(actionsRef);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (modelDisabled) closeMenus();
  }, [modelDisabled, closeMenus]);
  return (
    <form
      ref={formRef}
      className="chat-composer composer-surface"
      data-chat-composer={variant}
      data-desktop-composer={desktopComposer || undefined}
      data-pencil-node={
        compactChat ? "c27Fq7" : variant === "agent" ? "cmpf_3z" : "Qq6DS"
      }
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          !input.trim() ||
          submittingRef.current ||
          disabled ||
          submitDisabled
        )
          return;
        if (readingFiles) {
          onStatus("正在读取参考素材，请稍候再提交。");
          return;
        }
        try {
          submittingRef.current = true;
          setIsSubmitting(true);
          await onSubmitMessage(input.trim());
        } finally {
          submittingRef.current = false;
          setIsSubmitting(false);
        }
      }}
    >
      <TokenizedComposerInput
        ariaLabel="对话内容"
        maxLength={7500}
        value={input}
        onChange={onInputChange}
        attachments={composerDraft?.attachments}
        onReferenceSlotChange={onAttachmentRoleChange}
        onRemoveReference={onRemoveAttachment}
        onSubmit={() => formRef.current?.requestSubmit()}
        disabled={disabled}
        placeholder={placeholder}
        setStatus={onStatus}
      />
      <StartAttachmentList
        attachments={composerDraft?.attachments ?? []}
        onRemove={onRemoveAttachment}
      />
      <ModelVariantControl
        disabled={modelDisabled}
        selection={modelSelection}
        onSelect={(selection) => {
          if (!modelDisabled) onSelectModel(selection.model, selection);
        }}
      />
      <ConversationActions
        desktopComposer={desktopComposer}
        pencilNode={variant === "agent" ? "cmpf_45" : "mRXlS"}
        actionsRef={actionsRef}
        fileInput={fileInput}
        onAddFiles={onAddFiles}
        attachmentMenu={
          desktopComposer || variant === "agent" || referenceReplacement
            ? {
                open: addMenuOpen,
                toggle: () => toggleMenu("add"),
                close: closeMenus,
                canvasReferencePicker,
                referenceReplacement,
              }
            : undefined
        }
        composerDraft={composerDraft}
        submitting={isSubmitting}
        submitDisabled={Boolean(disabled || submitDisabled || !input.trim())}
        attachmentDisabled={attachmentDisabled}
        modelDisabled={modelDisabled}
        currentModel={currentModel}
        modelControl={renderModelControl?.(
          modelMenuOpen,
          () => toggleMenu("model"),
          closeMenus,
        )}
        modelOptions={modelOptions}
        modelSelection={modelSelection}
        modelMenuOpen={modelMenuOpen}
        onToggleModel={() => toggleMenu("model")}
        onSelectModel={(option, selection) => {
          if (!modelDisabled) onSelectModel(option, selection);
          closeMenus();
        }}
        onConfigureModel={() => {
          closeMenus();
          onOpen("settings/providers");
        }}
        onOpen={onOpen}
        skillMenuOpen={skillMenuOpen}
        onToggleSkill={() => toggleMenu("skill")}
        pluginMenuOpen={pluginMenuOpen}
        onTogglePlugin={() => toggleMenu("plugin")}
        modeMenuRef={modeMenuRef}
        modeMenuOpen={modeMenuOpen}
        skills={skills}
        onApplySkill={async (record) => {
          const message = await onApplySkill?.(record);
          closeMenus();
          onStatus(message ?? "当前草稿不可用，未应用 Skill。");
        }}
        approvalMode={approvalMode}
        onToggleMode={() => toggleMenu("mode")}
        onSelectMode={(value) => {
          onSelectMode(value);
          closeMenus();
          onStatus(
            value === "auto"
              ? "自动模式：执行当前任务；需要的权限、成本与外传审批仍会保留。"
              : "询问模式：提交或执行操作前请求确认。",
          );
        }}
        input={input}
        onVoiceChange={onVoiceChange}
        onVoiceStatus={onVoiceStatus}
        voiceEnabled={voiceEnabled}
        voiceSessionKey={voiceSessionKey}
      />
      <ExtensionSlot id="composer.below" />
    </form>
  );
}
