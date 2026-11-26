import { appendToActiveAgentDraft } from "../features/agent/index.ts";
import UiIcon from "./UiIcon";

const suggestions = [
  { text: "整理思路，制定创作计划", icon: "clipboard-list" },
  { text: "根据参考素材制作一张海报", icon: "image" },
  { text: "继续上次任务", icon: "history" },
] as const;

const ASTRA_RESEARCH_PROMPT =
  "请作为 Astra 视觉调研助手，围绕当前创作主题归纳：1）主色调与光比参考；2）推荐焦段与机位语言；3）可直接转为画布节点的分镜设定要点。";

export default function AgentConversationStart({
  draftKey,
  onError,
}: {
  draftKey: string;
  onError: (message: string) => void;
}) {
  return (
    <>
      <section className="agent-conversation-start" aria-label="新对话">
        <h3>从一个想法开始</h3>
        <p>描述目标，Agent 会规划步骤并协助完成。</p>
        <div data-pencil-node="VEpGo">
          {suggestions.map(({ text, icon }) => (
            <button
              key={text}
              type="button"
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
      <aside
        className="astra-research-card"
        aria-label="Astra 视觉调研助手"
        data-pencil-node="amdIY"
      >
        <div className="astra-research-head">
          <strong>Astra 视觉调研助手</strong>
          <span>前期设定归纳</span>
        </div>
        <p>
          自动归纳光比、机位参考与色彩情绪板，不离开工作台完成视觉前期设定。
        </p>
        <div className="astra-research-points">
          <span>光比与色彩情绪板</span>
          <span>焦段与镜头语言</span>
        </div>
        <button
          type="button"
          className="astra-research-action"
          onClick={(event) => {
            const result = appendToActiveAgentDraft(
              draftKey,
              ASTRA_RESEARCH_PROMPT,
            );
            onError(result.applied ? "" : result.message);
            if (result.applied)
              event.currentTarget
                .closest(".conversation-panel")
                ?.querySelector<HTMLElement>('[aria-label="对话内容"]')
                ?.focus();
          }}
        >
          <UiIcon name="sparkles" size={14} />
          填入视觉调研模板
        </button>
      </aside>
    </>
  );
}
