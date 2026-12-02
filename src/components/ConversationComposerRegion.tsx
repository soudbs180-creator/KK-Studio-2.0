import ReferenceReplacementAction from "./ReferenceReplacementAction.tsx";
import { isTauri } from "@tauri-apps/api/core";
import { useState, type RefObject } from "react";
import type { CreationDraft } from "../features/creation/index.ts";
import type { ModelSelection } from "../features/models/index.ts";
import type { SkillRecord } from "../features/skills/index.ts";
import type { AgentConversationProps } from "./AgentConversationMessages";
import type { AgentDraftState } from "../features/agent/index.ts";
import AgentComposer from "./AgentComposer";
import ConversationComposer from "./ConversationComposer";

export default function ConversationComposerRegion({
  showUsageNotice,
  agent,
  draftKey,
  draftState,
  agentActive,
  agentConnecting,
  agentModel,
  input,
  onInputChange,
  onDraftChange,
  onSubmitMessage,
  disabled,
  modelDisabled,
  submitDisabled,
  placeholder,
  composerDraft,
  onRemoveAttachment,
  fileInput,
  onAddFiles,
  readingFiles,
  onStatus,
  currentModel,
  modelOptions,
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
  showUsageNotice: boolean;
  agent?: AgentConversationProps;
  draftKey: string;
  draftState: AgentDraftState;
  agentActive: boolean;
  agentConnecting: boolean;
  agentModel?: string;
  input: string;
  onInputChange: (value: string) => void;
  onDraftChange?: (patch: Partial<CreationDraft>) => void;
  onSubmitMessage: (message: string) => Promise<void>;
  disabled: boolean;
  modelDisabled: boolean;
  submitDisabled: boolean;
  placeholder: string;
  composerDraft?: CreationDraft;
  onRemoveAttachment: (id: string) => void;
  fileInput: RefObject<HTMLInputElement>;
  onAddFiles: (files: FileList | null) => void;
  readingFiles: number;
  onStatus: (status: string) => void;
  currentModel?: string;
  modelOptions: string[];
  modelSelection?: ModelSelection;
  onSelectModel: (option: string, selection?: ModelSelection) => void;
  onOpen: (id: string) => void;
  skills: SkillRecord[];
  onApplySkill?: (record: SkillRecord) => string | Promise<string>;
  approvalMode: "auto" | "ask";
  onSelectMode: (value: "auto" | "ask") => void;
  voiceEnabled: boolean;
  onVoiceChange: (value: string) => void;
  onVoiceStatus: (status: string) => void;
  voiceSessionKey: string;
}) {
  const [replacementOpen, setReplacementOpen] = useState(false);
  const replacement = agent?.referenceReplacement;
  const hasReferenceSource = Boolean(agent?.canvasImages?.length);
  return (
    <>
      <ReferenceReplacementAction
        key={draftKey}
        agent={agent}
        open={replacementOpen}
        onClose={() => setReplacementOpen(false)}
      />
      <AgentComposer
        agent={agent}
        draftKey={draftKey}
        draftState={draftState}
        active={agentActive}
        onDraftChange={onDraftChange}
        composer={
          <ConversationComposer
            key={draftKey}
            input={input}
            onInputChange={onInputChange}
            onAttachmentRoleChange={(id, role) =>
              onDraftChange?.({
                attachments: (composerDraft?.attachments ?? []).map((a) =>
                  a.id === id ? { ...a, role } : a,
                ),
              })
            }
            onSubmitMessage={onSubmitMessage}
            disabled={disabled || (agentActive && agentConnecting)}
            modelDisabled={modelDisabled}
            submitDisabled={submitDisabled}
            placeholder={placeholder}
            composerDraft={composerDraft}
            onRemoveAttachment={onRemoveAttachment}
            fileInput={fileInput}
            onAddFiles={onAddFiles}
            readingFiles={readingFiles}
            referenceReplacement={
              hasReferenceSource && replacement
                ? {
                    disabled:
                      disabled ||
                      agentConnecting ||
                      agent?.sending === true ||
                      replacement.tasks.some(({ status }) =>
                        ["running", "queued"].includes(status),
                      ),
                    open: () => setReplacementOpen(true),
                  }
                : undefined
            }
            onStatus={onStatus}
            currentModel={
              agentActive ? agentModel || "Codex 账号默认" : currentModel
            }
            modelOptions={
              agentActive
                ? ["Codex 账号默认", ...(agent?.models ?? [])]
                : modelOptions
            }
            modelSelection={modelSelection}
            onSelectModel={onSelectModel}
            onOpen={onOpen}
            skills={skills}
            onApplySkill={onApplySkill}
            approvalMode={approvalMode}
            onSelectMode={onSelectMode}
            voiceEnabled={voiceEnabled}
            onVoiceChange={onVoiceChange}
            onVoiceStatus={onVoiceStatus}
            voiceSessionKey={voiceSessionKey}
          />
        }
      />
      {isTauri() && showUsageNotice && (
        <p className="conversation-composer-notice" data-pencil-node="cmpf_5c">
          请合法使用，避免侵权。AI 可能出错，请核查重要信息。
        </p>
      )}
    </>
  );
}
