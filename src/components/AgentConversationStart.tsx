import { appendToActiveAgentDraft } from "../features/agent/index.ts";
import UiIcon from "./UiIcon";

const suggestions = [
  { text: "整理思路，制定创作计划", icon: "clipboard-list" },
  { text: "根据参考素材制作一张海报", icon: "image" },
  { text: "继续上次任务", icon: "history" },
] as const;

export default function AgentConversationStart({
  draftKey,
  onError,
}: {
  draftKey: string;
  onError: (message: string) => void;
}) {
  return (
    <section className="agent-conversation-start" aria-label="新对话">
      <h3>从一个想法开始</h3>
      <p>描述目标，Agent 会规划步骤并协助完成。</p>
      <div data-pencil-node="VEpGo">
        {suggestions.map(({ text, icon }) => (
          <button
            key={text}
            type="button"
            data-kk-action="chat-apply-example"
            onClick={(event) => {
              const result = appendToActiveAgentDraft(draftKey, text);
              onError(result.applied ? "" : result.message);
              if (result.applied)
                event.currentTarget
                  .closest(".conversation-panel")
                  ?.querySelector<HTMLElement>('[aria-label="对话内容"]')
                  ?.focus();
            }}
          >
            <UiIcon name={icon} size={16} />
            {text}
          </button>
        ))}
      </div>
    </section>
  );
}
