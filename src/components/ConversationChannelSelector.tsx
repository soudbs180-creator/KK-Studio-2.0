import { safeStorage } from "../features/agent/index.ts";

const CHANNEL_HINTS: Record<string, string> = {
  codex: "画布协同 · 可读改节点",
  google: "多模态对话与生图",
  direct: "单次直连 · 项目 API",
};

export default function ConversationChannelSelector({
  value,
  disabled,
  onChange,
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const hint = CHANNEL_HINTS[value] ?? CHANNEL_HINTS.codex;
  return (
    <div className="chat-agent-controls">
      <label>
        执行方式{" "}
        <select
          aria-label="执行方式"
          value={value}
          disabled={disabled}
          onChange={(event) => {
            safeStorage.setItem("kk-chat-channel", event.target.value);
            onChange(event.target.value);
          }}
        >
          <option value="codex">Codex 主 Agent（默认）</option>
          <option value="google">Google Gemini · 对话与生图</option>
          <option value="direct">直接生成 · 项目 API</option>
        </select>
      </label>
      <span className="chat-channel-mode-hint" data-mode={value}>
        {hint}
      </span>
    </div>
  );
}
