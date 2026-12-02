import {
  useContext,
  useState,
  useSyncExternalStore,
  type ComponentProps,
} from "react";
import { readProviderConnections } from "../../features/creation/index.ts";
import {
  MODEL_ACCESS_CHANNELS,
  type ModelAccessChannel,
} from "../../domain/modelAccessChannels";
import ModelAccessSettings from "./ModelAccessSettings";
import UiIcon from "../UiIcon";

import type { ProviderConnection } from "../../domain/providerConnections";
import { providerChannel } from "../../domain/modelChannels";
import { supportsComfyDevice } from "../../features/comfyui/index.ts";
import { SettingsNavigationContext } from "./SettingsNavigationContext";
import { Badge, Button } from "../ui";
import SavedModelConnections from "./SavedModelConnections";
import SavedConnectionModels from "./SavedConnectionModels";
import AgentConnectionSettings from "./AgentConnectionSettings";
import { useSettingsNavigationBusy } from "./useSettingsBusy";
import { agentConnection } from "../../features/agent/index.ts";
import { CodexUsageReadings } from "./ProviderUsageReadings";

function subscribeConnections(update: () => void) {
  window.addEventListener("kk:provider-connections", update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener("kk:provider-connections", update);
    window.removeEventListener("storage", update);
  };
}

const EMPTY: ProviderConnection[] = [];
function readConnections() {
  const items = readProviderConnections();
  return items.length ? items : EMPTY;
}

type Page = "home" | "add" | "editor" | "models" | "agent";
const CHANNEL_ICONS = {
  api: "key-round",
  cli: "terminal",
  local: "hard-drive",
  oauth: "user-round",
} as const;
const AGENT_STATUS = {
  connected: "已连接",
  connecting: "连接中",
  disconnected: "未连接",
  error: "连接异常",
} as const;

export default function ModelAccessEntry(
  props: ComponentProps<typeof ModelAccessSettings>,
) {
  const { busy, providersVisit } = useContext(SettingsNavigationContext);
  const reportAgentBusy = useSettingsNavigationBusy();
  const all = useSyncExternalStore(subscribeConnections, readConnections);
  const agent = useSyncExternalStore(
    agentConnection.subscribe,
    agentConnection.getState,
  );
  const showCodexUsage = agent.status === "connected";
  const connections = supportsComfyDevice()
    ? all
    : all.filter((item) => item.kind !== "local_comfyui");
  const [method, setMethod] = useState<ModelAccessChannel | undefined>(
    props.initialMethod,
  );
  const [page, setPage] = useState<Page>(
    props.initialMethod ? "editor" : "home",
  );
  const [selected, setSelected] = useState<ProviderConnection>();
  const [modelConnectionId, setModelConnectionId] = useState<string>();
  const [fresh, setFresh] = useState(false);
  const [visit, setVisit] = useState(providersVisit);
  if (visit !== providersVisit) {
    setVisit(providersVisit);
    setPage("home");
  }
  const home = () => {
    setPage("home");
    setMethod(undefined);
  };
  function configure(item: ProviderConnection) {
    const channel =
      item.kind === "user_oauth_local" && item.channel !== "cli"
        ? "oauth"
        : providerChannel(item);
    setSelected(item);
    setFresh(false);
    setMethod(channel === "relay" || channel === "official" ? "api" : channel);
    setPage("editor");
  }
  function choose(channel: ModelAccessChannel) {
    setSelected(undefined);
    setFresh(connections.length > 0);
    setMethod(channel);
    setPage("editor");
  }
  function models(id?: string) {
    setModelConnectionId(id);
    setPage("models");
  }
  const hasSuppliers = connections.length > 0;
  const chooser = page === "add" || (page === "home" && !hasSuppliers);
  const agentCard = (
    <section className="saved-connection-row provider-agent-card">
      <div className="saved-connection-label">
        <div className="saved-connection-name">
          <h3>Codex 登录身份</h3>
          <Badge variant="neutral">{AGENT_STATUS[agent.status]}</Badge>
        </div>
        <p>主 Agent 使用本机 Codex 的登录身份。</p>
        {showCodexUsage && <CodexUsageReadings />}
      </div>
      <Button
        heightTier="40px"
        data-kk-action="settings.providers.agent"
        onClick={() => setPage("agent")}
      >
        管理主 Agent
      </Button>
    </section>
  );
  return (
    <>
      {page !== "home" && page !== "editor" && (
        <Button
          className="model-access-overview-back"
          variant="ghost"
          disabled={busy}
          onClick={home}
        >
          返回模型接入
        </Button>
      )}
      {page === "home" && hasSuppliers && (
        <SavedModelConnections
          active={props.active !== false}
          connections={connections}
          agentCard={agentCard}
          onAdd={() => {
            setMethod(undefined);
            setPage("add");
          }}
          onConfigure={configure}
          onModels={models}
        />
      )}
      {page === "agent" && (
        <section className="model-access-saved">
          <h2
            className="settings-page-title"
            id={props.active ? "settings-section-title" : undefined}
          >
            Codex 登录身份
          </h2>
          <AgentConnectionSettings
            onFeedback={props.onFeedback}
            onBusyChange={reportAgentBusy}
          />
        </section>
      )}
      {page === "models" && (
        <SavedConnectionModels
          initialId={modelConnectionId}
          active={props.active !== false}
          connections={connections}
        />
      )}
      {method && (
        <div className="model-access-editor" hidden={page !== "editor"}>
          <ModelAccessSettings
            key={method + ":" + (selected?.id ?? (fresh ? "new" : "default"))}
            {...props}
            active={props.active !== false && page === "editor"}
            initialMethod={method}
            onClose={home}
            initialConnection={selected}
            newConnection={fresh}
          />
        </div>
      )}
      {chooser && (
        <section className="model-access-entry" data-pencil-node="S0tP2">
          <h2
            className="settings-page-title"
            id={props.active ? "settings-section-title" : undefined}
          >
            {page === "add" ? "添加连接" : "连接与供应商"}
          </h2>
          <p className="settings-section-intro">
            {page === "add"
              ? "先选连接方式，再填写该方式所需的信息。"
              : "主 Agent 与供应商连接分开管理。"}
          </p>
          {page === "home" && agentCard}
          <div
            className="model-entry-options"
            role="group"
            aria-label="选择接入方式"
          >
            {MODEL_ACCESS_CHANNELS.map((channel) => (
              <button
                key={channel.id}
                type="button"
                className="model-entry-option"
                aria-label={channel.label}
                disabled={busy}
                title={busy ? "连接操作进行中，完成后可切换渠道" : undefined}
                data-kk-action={`model-access-${channel.id}`}
                onClick={() => choose(channel.id)}
              >
                <span className="model-entry-icon-box" aria-hidden="true">
                  <UiIcon name={CHANNEL_ICONS[channel.id]} size={20} />
                </span>
                <span>
                  <strong>{channel.label}</strong>
                  <small>{channel.desc}</small>
                </span>
                <UiIcon name="chevron-right" size={16} />
              </button>
            ))}
          </div>
          <small>已保存连接的密钥只用于向该供应商发起请求。</small>
        </section>
      )}
    </>
  );
}
