import { useLocalConversationMessages } from "./useLocalConversationMessages.ts";
import { ConversationResizeHandle } from "./ResizeHandle";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useConversationOverlay } from "./useConversationOverlay";
import useConversationAttachments from "./useConversationAttachments";
import type { CreationDraft } from "../features/creation/index.ts";
import type { ConversationPanelProps } from "./ConversationPanel.types";
import ConversationMessageFeed from "./ConversationMessageFeed";
import { conversationGenerationState } from "./conversationGenerationState.ts";
import ConversationCreativeSettings from "./ConversationCreativeSettings.tsx";
import ConversationTaskApproval from "./ConversationTaskApproval";
import ConversationHeader from "./ConversationHeader";
import ConversationComposerRegion from "./ConversationComposerRegion";
import GoogleConversationPanel from "./GoogleConversationPanel";
import ChatImageLightbox from "./chat/ChatImageLightbox.tsx";
import useConversationSubmit from "./useConversationSubmit";
import { useAgentDraftState } from "../features/agent/index.ts";
import useConversationSelection from "./useConversationSelection";
import { canSubmitGeneration, getDisabledReason } from "../domain/uiGovernance";
export default function ConversationPanel({
  overlay = false,
  onClose,
  onOpen,
  project,
  currentModel,
  modelConfigured = false,
  onModelChange,
  composerDraft,
  onDraftChange,
  voiceEnabled = true,
  modelOptions = [],
  onSend,
  onDeleteMessage,
  onRewindMessage,
  onCleanBranch,
  rewindBusy = false,
  skills = [],
  onApplySkill,
  agent,
  onSelectChat,
  onCreateChat,
  executionDisabledReason,
  readOnlyMessages,
}: ConversationPanelProps) {
  const panelRef = useConversationOverlay(overlay);
  const [agentMenu, setAgentMenu] = useState<HTMLDivElement | null>(null);
  const agentDraftState = useAgentDraftState();
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("");
  const [approvalMode, setApprovalMode] = useState<"auto" | "ask">(
    composerDraft?.approvalMode ?? "auto",
  );
  const [pendingApproval, setPendingApproval] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<Pick<
    React.ComponentProps<typeof ChatImageLightbox>,
    "src" | "prompt"
  > | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const draftRevision = useRef(0);
  const agentBusy = Boolean(agent?.sending || agent?.connecting);
  const blocked = Boolean(executionDisabledReason);
  const locked = [blocked, submitting, agentBusy, rewindBusy].some(Boolean);
  const draftKey = JSON.stringify([project?.id, project?.activeChatId]);
  useEffect(() => setSubmitting(false), [draftKey]);
  const { channel, agentSelection, agentModel, changeChannel, selectModel } =
    useConversationSelection({
      projectId: draftKey,
      draft: composerDraft,
      locked,
      patch: updateDraft,
      onApiModel: onModelChange,
      onStatus: setStatus,
    });
  const agentActive = Boolean(agent && channel === "codex" && !blocked);
  useLayoutEffect(() => {
    setInput(composerDraft?.prompt ?? "");
    setApprovalMode(composerDraft?.approvalMode ?? "auto");
    setPendingApproval(null);
    setStatus("");
  }, [draftKey, composerDraft?.prompt, composerDraft?.approvalMode]);
  const { visibleMessages, deleteMessage, setMessages } =
    useLocalConversationMessages({
      project,
      readOnlyMessages,
      onDeleteMessage,
    });
  function updateDraft(patch: Partial<CreationDraft>): void {
    if (blocked || !onDraftChange || !composerDraft) return;
    draftRevision.current++;
    onDraftChange({ ...composerDraft, ...patch, updatedAt: Date.now() });
  }
  function changeInput(prompt: string): void {
    setInput(prompt);
    updateDraft({ prompt });
  }
  const { fileInput, addFiles, readingFiles, setReference } =
    useConversationAttachments({
      draftKey,
      attachments: composerDraft?.attachments ?? [],
      onChange: (attachments) => updateDraft({ attachments }),
      onStatus: setStatus,
    });
  const handleSetReference =
    onDraftChange && composerDraft && !blocked ? setReference : undefined;
  const title =
    project?.name && project.name !== "未命名项目" ? project.name : "新对话";
  const directState = conversationGenerationState(
    input,
    readingFiles,
    modelConfigured,
  );
  const directDisabledReason = getDisabledReason(directState);
  const submitMessage = useConversationSubmit({
    draftKey,
    input,
    getDraftRevision: () => draftRevision.current,
    submitting,
    setSubmitting,
    agentActive,
    approvalMode,
    pendingApproval,
    setPendingApproval,
    setStatus,
    onSend: executionDisabledReason ? () => executionDisabledReason : onSend,
    onDraftChange,
    composerDraft,
    setInput,
    setMessages,
  });
  if (channel === "google" && project && !executionDisabledReason)
    return (
      <GoogleConversationPanel
        project={project}
        draftState={agentDraftState}
        onClose={onClose}
        onOpen={onOpen}
        onChannelChange={changeChannel}
        overlay={overlay}
        codexBusy={agentBusy}
        onDraftChange={updateDraft}
        onSelectChat={onSelectChat}
      />
    );
  return (
    <aside
      ref={panelRef}
      className="conversation-panel"
      data-pencil-node="C5yCOp"
      data-overlay={overlay}
    >
      <ConversationResizeHandle />
      <ConversationHeader
        title={title}
        messageCount={
          agentActive ? (agent?.messages.length ?? 0) : visibleMessages.length
        }
        onStatus={setStatus}
        onClose={onClose}
        chats={project?.chats}
        activeChatId={project?.activeChatId}
        onSelectChat={onSelectChat}
        onCreateChat={onCreateChat}
        agentMenuRef={setAgentMenu}
        settings={
          agent ? (
            <ConversationCreativeSettings
              channel={channel}
              locked={locked}
              onChannel={changeChannel}
              mode={composerDraft?.creativeContextMode}
              onMode={
                onDraftChange && composerDraft
                  ? (mode) => updateDraft({ creativeContextMode: mode })
                  : undefined
              }
              branch={onCleanBranch}
              onStatus={setStatus}
            />
          ) : undefined
        }
      />
      <ConversationMessageFeed
        agentMenu={agentMenu}
        agent={agent}
        agentActive={agentActive}
        exampleDraftKey={
          blocked || rewindBusy || submitting ? undefined : draftKey
        }
        messages={visibleMessages}
        onDelete={deleteMessage}
        onRewind={locked ? undefined : onRewindMessage}
        onStatus={setStatus}
        onConfigure={() => onOpen("settings/providers")}
        onConfigureDirect={
          directState === "service-unconfigured"
            ? () => onOpen("settings/providers")
            : undefined
        }
        onPreviewImage={(src, prompt) => setPreviewImage({ src, prompt })}
        onSetReference={handleSetReference}
        status={
          executionDisabledReason ||
          status ||
          (!agentActive && input.trim() ? (directDisabledReason ?? "") : "")
        }
      />
      <ConversationComposerRegion
        key={draftKey}
        showUsageNotice={!overlay}
        agent={agent}
        draftKey={draftKey}
        draftState={agentDraftState}
        agentActive={agentActive}
        agentConnecting={Boolean(agent?.connecting)}
        agentModel={agentModel}
        input={input}
        onInputChange={changeInput}
        onDraftChange={updateDraft}
        onSubmitMessage={submitMessage}
        disabled={
          blocked || submitting || rewindBusy || (agentActive && agentBusy)
        }
        modelDisabled={locked}
        submitDisabled={
          blocked ||
          rewindBusy ||
          submitting ||
          (!agentActive &&
            (!canSubmitGeneration(directState) || readingFiles > 0))
        }
        placeholder="描述你想要生成的内容"
        composerDraft={composerDraft}
        onRemoveAttachment={(id) =>
          updateDraft({
            attachments: (composerDraft?.attachments ?? []).filter(
              (item) => item.id !== id,
            ),
          })
        }
        fileInput={fileInput}
        onAddFiles={addFiles}
        readingFiles={readingFiles}
        onStatus={setStatus}
        currentModel={currentModel}
        modelOptions={modelOptions}
        modelSelection={
          agentActive
            ? agentSelection
            : {
                source: "api",
                model: currentModel ?? "",
                connectionId: project?.composerDraft.providerConnectionId,
              }
        }
        onSelectModel={selectModel}
        onOpen={onOpen}
        skills={skills}
        onApplySkill={onApplySkill}
        approvalMode={
          agentActive
            ? agent?.permissionMode === "request"
              ? "ask"
              : "auto"
            : approvalMode
        }
        onSelectMode={(value) => {
          setApprovalMode(value);
          if (agentActive) {
            agent?.onPermissionModeChange(
              value === "ask" ? "request" : "automatic",
            );
          } else updateDraft({ approvalMode: value });
        }}
        voiceEnabled={voiceEnabled && !submitting && !executionDisabledReason}
        onVoiceChange={changeInput}
        onVoiceStatus={setStatus}
        voiceSessionKey={draftKey}
      />
      {!agentActive && pendingApproval && (
        <ConversationTaskApproval
          onConfirm={() => void submitMessage(pendingApproval)}
          onCancel={() => {
            setPendingApproval(null);
            setStatus("已取消本次执行，输入仍保留。");
          }}
        />
      )}
      {previewImage && (
        <ChatImageLightbox
          src={previewImage.src}
          prompt={previewImage.prompt}
          onClose={() => setPreviewImage(null)}
          onSetReference={handleSetReference}
        />
      )}
    </aside>
  );
}
