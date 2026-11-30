import {
  MODEL_ACCESS_CHANNELS,
  API_METHODS,
  type ModelAccessChannel,
} from "../../domain/modelAccessChannels.ts";

export type ApiMethod = (typeof API_METHODS)[number]["id"];

export function ApiMethodTabs({
  apiMethod,
  busy,
  onSelect,
}: {
  apiMethod: ApiMethod;
  busy: boolean;
  onSelect: (method: ApiMethod) => void;
}) {
  return (
    <div className="cli-tool-subnav" role="tablist" aria-label="API 服务类型">
      {API_METHODS.map((method) => (
        <button
          key={method.id}
          type="button"
          role="tab"
          className={`cli-subtab-btn ${apiMethod === method.id ? "is-active" : ""}`}
          aria-selected={apiMethod === method.id}
          aria-controls="channel-panel-api"
          disabled={busy}
          onClick={() => onSelect(method.id)}
        >
          {method.label} {method.badge}
        </button>
      ))}
    </div>
  );
}

export function ChannelSegmentedNav({
  currentChannel,
  busy,
  onSelect,
}: {
  currentChannel: ModelAccessChannel;
  busy: boolean;
  onSelect: (ch: ModelAccessChannel) => void;
}) {
  return (
    <nav className="model-access-channel-nav" aria-label="模型接入渠道导航">
      <div
        className="channel-segmented-tabs"
        role="tablist"
        aria-label="4 大模型接入渠道"
        data-kk-action="model-access-channels"
      >
        {MODEL_ACCESS_CHANNELS.map((ch) => (
          <button
            key={ch.id}
            type="button"
            role="tab"
            data-channel={ch.id}
            aria-selected={currentChannel === ch.id}
            aria-controls={`channel-panel-${ch.id}`}
            disabled={busy}
            className={`channel-tab-button ${currentChannel === ch.id ? "is-active" : ""}`}
            onClick={() => {
              if (!busy) onSelect(ch.id);
            }}
          >
            <span className="tab-label">{ch.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
