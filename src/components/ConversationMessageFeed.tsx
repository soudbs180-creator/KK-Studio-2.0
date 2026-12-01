import ConversationMessages, {
  type ConversationMessageView,
} from "./ConversationMessages";
import AgentConversationMessages, {
  type AgentConversationProps,
} from "./AgentConversationMessages";

export default function ConversationMessageFeed({
  agent,
  agentActive,
  agentMenu,
  exampleDraftKey,
  messages,
  onDelete,
  onRewind,
  onStatus,
  onConfigure,
  onConfigureDirect,
  onPreviewImage,
  onSetReference,
  status,
}: {
  agent?: AgentConversationProps;
  agentActive: boolean;
  agentMenu: HTMLDivElement | null;
  exampleDraftKey?: string;
  messages: ConversationMessageView[];
  onDelete: (messageId: string) => void;
  onRewind?: (messageId: string) => Promise<void>;
  onStatus: (status: string) => void;
  onConfigure: () => void;
  onConfigureDirect?: () => void;
  onPreviewImage?: (src: string, prompt?: string) => void;
  onSetReference?: (src: string) => void;
  status: string;
}) {
  return (
    <div className="conversation-messages">
      {agentActive && agent ? (
        <AgentConversationMessages
          agent={agent}
          agentMenu={agentMenu}
          exampleDraftKey={exampleDraftKey}
          onConfigure={onConfigure}
          onPreviewImage={onPreviewImage}
          onSetReference={onSetReference}
        />
      ) : (
        <ConversationMessages
          messages={messages}
          onDelete={onDelete}
          onRewind={onRewind}
          onStatus={onStatus}
          onConfigure={onConfigureDirect}
          onPreviewImage={onPreviewImage}
          onSetReference={onSetReference}
        />
      )}
      {status && (
        <p className="chat-status" role="status" data-pencil-node="hyD6b">
          {status}
        </p>
      )}
      {!agentActive && messages.length > 0 && onConfigureDirect && (
        <div className="chat-agent-controls">
          <button type="button" onClick={onConfigureDirect}>
            前往模型设置
          </button>
        </div>
      )}
    </div>
  );
}
