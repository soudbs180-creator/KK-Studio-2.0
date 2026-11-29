import type { ChatItem } from "../features/creation/index.ts";
import UiIcon from "./UiIcon";
import ConversationChatTabs from "./ConversationChatTabs.tsx";
import type { ReactNode } from "react";

export interface ConversationHeaderProps {
  title: string;
  messageCount: number;
  onStatus: (message: string) => void;
  onClose: () => void;
  chats?: Record<string, ChatItem>;
  activeChatId?: string;
  onSelectChat?: (chatId: string) => void;
  onCreateChat?: () => void;
  settings?: ReactNode;
  agentMenuRef?: (node: HTMLDivElement | null) => void;
}

export default function ConversationHeader({
  title,
  messageCount,
  onStatus,
  onClose,
  chats,
  activeChatId,
  onSelectChat,
  onCreateChat,
  settings,
  agentMenuRef,
}: ConversationHeaderProps) {
  const hasMultipleChats = Boolean(chats && Object.keys(chats).length > 1);

  return (
    <header className="conversation-header" data-pencil-node="LYmMd">
      <div className="conversation-header-row">
        {hasMultipleChats ? (
          <ConversationChatTabs
            chats={chats!}
            activeChatId={activeChatId}
            onSelectChat={onSelectChat}
          />
        ) : (
          <strong>{title}</strong>
        )}
        <div className="conversation-header-actions">
          <button
            type="button"
            className="conversation-header-history-btn"
            aria-label="对话记录"
            onClick={() =>
              onStatus(
                messageCount
                  ? "本次会话共 " + messageCount + " 条消息。"
                  : "还没有对话，输入内容开始。",
              )
            }
          >
            <UiIcon name="history" size={16} />
          </button>
          <button
            type="button"
            aria-label="新建对话"
            title={
              onCreateChat ? "新建对话" : "多聊天隔离尚未完成，暂不可新建聊天。"
            }
            disabled={!onCreateChat}
            onClick={onCreateChat}
          >
            <UiIcon name="plus" size={16} />
          </button>
          <details
            className="conversation-header-more"
            onBlur={({ currentTarget, relatedTarget }) => {
              if (relatedTarget && !currentTarget.contains(relatedTarget))
                currentTarget.open = false;
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.currentTarget.open = false;
                event.currentTarget.querySelector("summary")?.focus();
                event.stopPropagation();
              }
            }}
          >
            <summary aria-label="会话更多" title="会话更多">
              <UiIcon name="ellipsis" size={16} />
            </summary>
            <div className="conversation-settings-menu">
              {settings}
              <div ref={agentMenuRef} />
              <button
                type="button"
                onClick={() => onStatus(`本次会话共 ${messageCount} 条消息。`)}
              >
                会话信息
              </button>
            </div>
          </details>
          <button
            type="button"
            className="conversation-header-close-btn"
            aria-label="收起对话"
            onClick={onClose}
          >
            <UiIcon name="panel-right-close" size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}
