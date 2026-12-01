import type { ComponentProps } from "react";
import type { WorkbenchController } from "./useWorkbenchController.ts";
import type ConversationPanel from "../components/ConversationPanel";
import {
  agentConnection,
  desktopAgentLifecycle,
} from "../features/agent/index.ts";
import {
  parseModelProvider,
  MODEL_PROVIDER_STORAGE_KEY,
} from "../domain/modelProvider";
export function workbenchChatBindings(
  model: WorkbenchController,
): Pick<
  ComponentProps<typeof ConversationPanel>,
  "modelOptions" | "agent" | "onClose"
> {
  const {
    setChat,
    setMobileChat,
    activeProject,
    projectAgentPorts,
    selectedChat,
    conversationDraft,
    rewindAgentMessage,
    agentPermission,
    agentState,
    desktopAgentState,
  } = model;
  return {
    modelOptions: [
      ...new Set(
        [
          conversationDraft?.model ?? activeProject?.model,
          parseModelProvider(localStorage.getItem(MODEL_PROVIDER_STORAGE_KEY))
            .profile.model,
        ].filter((model): model is string => Boolean(model)),
      ),
    ],
    agent: activeProject
      ? {
          connected: agentState.status === "connected",
          onRewind: rewindAgentMessage,
          connectionRevision: agentState.connectionRevision,
          conversation: agentState.conversation,
          preparing: agentState.preparing,
          connecting:
            agentState.status === "connecting" || desktopAgentState.pending,
          error: agentState.error || desktopAgentState.error,
          usage: agentState.usage,
          usageError: agentState.usageError,
          onRefreshUsage: () => {
            void agentConnection.refreshUsage();
          },
          models: agentState.models.map((model) => model.model || model.id),
          onConnect: (fresh) => {
            void desktopAgentLifecycle.connect(fresh).catch((error) => {
              console.warn(
                "[App] desktopAgentLifecycle connect failed:",
                error,
              );
            });
          },
          sending: agentState.sending,
          freshDisabledReason: activeProject.chats
            ? "当前聊天的线程不能被替换；请继续当前聊天。"
            : undefined,
          activity: agentState.activity,
          messages:
            agentState.status === "disconnected" ||
            agentState.status === "error"
              ? (selectedChat?.messages ?? []).map(
                  ({ content, ...message }) => ({
                    ...message,
                    text: content,
                  }),
                )
              : agentState.messages,
          pendingApproval: agentState.pendingApproval,
          permissionMode: agentPermission,
          onPermissionModeChange: (mode) =>
            agentConnection.setPermissionMode(mode),
          ...projectAgentPorts(activeProject),
          onInterrupt: () => agentConnection.interrupt(),
          onDecision: (decision) => agentConnection.resolveApproval(decision),
        }
      : undefined,
    onClose: () => {
      const focusAtClose = document.activeElement;
      setChat(false);
      setMobileChat(false);
      requestAnimationFrame(() => {
        // Do not steal focus if the user has already moved into
        // the canvas while React was closing the panel.
        if (
          document.activeElement === focusAtClose ||
          document.activeElement === document.body
        )
          document
            .querySelector<HTMLButtonElement>(".chat-reopen")
            ?.focus({ preventScroll: true });
      });
    },
  };
}
