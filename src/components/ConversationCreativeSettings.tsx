import {
  CREATIVE_CONTEXT_MODE_LABELS,
  CREATIVE_CONTEXT_MODES,
  type CreativeContextMode,
} from "../../packages/creation-contracts/index.ts";
import ConversationChannelRow from "./ConversationChannelRow.tsx";

export default function ConversationCreativeSettings({
  channel,
  locked,
  onChannel,
  mode,
  onMode,
  branch,
  onStatus,
}: {
  channel: string;
  locked: boolean;
  onChannel: (channel: string) => void;
  mode?: CreativeContextMode;
  onMode?: (mode: CreativeContextMode) => void;
  branch?: () => Promise<void>;
  onStatus: (status: string) => void;
}) {
  return (
    <>
      <ConversationChannelRow
        value={channel}
        disabled={locked}
        onChange={onChannel}
      />
      {channel === "codex" && onMode && (
        <label>
          创作模式
          <select
            data-kk-action="conversation.creative-mode"
            value={mode ?? "smart"}
            disabled={locked}
            onChange={(event) => {
              const next = CREATIVE_CONTEXT_MODES.find(
                (value) => value === event.target.value,
              );
              if (next) onMode(next);
            }}
          >
            {CREATIVE_CONTEXT_MODES.map((value) => (
              <option key={value} value={value}>
                {CREATIVE_CONTEXT_MODE_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
      )}
      {branch && (
        <button
          type="button"
          data-kk-action="conversation.clean-branch"
          disabled={locked}
          onClick={() =>
            void branch().catch((error) =>
              onStatus(
                error instanceof Error ? error.message : "创建分支失败。",
              ),
            )
          }
        >
          从产品事实重新创作
        </button>
      )}
    </>
  );
}
