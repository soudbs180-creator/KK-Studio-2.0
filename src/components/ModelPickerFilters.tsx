import { modelChannels, type PickerChannel } from "../domain/modelChannels";
import type { UserCapability } from "../features/models/index.ts";

const shortChannelNames: Partial<Record<PickerChannel, string>> = {
  official: "官方 API",
  relay: "中转",
  oauth: "账号授权",
  cli: "CLI",
  local: "本地",
};

export function ModelPickerChannels({
  channel,
  onChannel,
}: {
  channel: PickerChannel | "all";
  onChannel: (channel: PickerChannel | "all") => void;
}) {
  return (
    <div
      className="kk-model-channels kk-model-source-tabs"
      role="group"
      aria-label="模型渠道"
    >
      <button
        type="button"
        aria-pressed={channel === "all"}
        onClick={() => onChannel("all")}
      >
        全部
      </button>
      {modelChannels.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          title={label}
          aria-label={label}
          aria-pressed={channel === id}
          onClick={() => onChannel(id)}
        >
          {shortChannelNames[id] ?? label}
        </button>
      ))}
    </div>
  );
}

export function ModelPickerCapabilities({
  value,
  onChange,
}: {
  value: UserCapability;
  onChange: (value: UserCapability) => void;
}) {
  return (
    <div
      className="kk-model-channels kk-model-capability-tabs"
      role="tablist"
      aria-label="模型能力分类"
    >
      {(["chat", "image"] as const).map((capability) => (
        <button
          key={capability}
          type="button"
          role="tab"
          data-capability={capability}
          aria-selected={value === capability}
          tabIndex={value === capability ? 0 : -1}
          onClick={() => onChange(capability)}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            const next = capability === "chat" ? "image" : "chat";
            onChange(next);
            event.currentTarget.parentElement
              ?.querySelector<HTMLButtonElement>(
                '[data-capability="' + next + '"]',
              )
              ?.focus();
          }}
        >
          {capability === "chat" ? "对话 / 推理" : "图像生成"}
        </button>
      ))}
    </div>
  );
}
