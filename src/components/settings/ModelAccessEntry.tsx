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
import { Button } from "../ui";
import SavedModelConnections from "./SavedModelConnections";
import SavedConnectionModels from "./SavedConnectionModels";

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

type Page = "home" | "add" | "editor" | "models";
const CHANNEL_ICONS = {
  api: "key-round",
  cli: "terminal",
  local: "hard-drive",
  oauth: "user-round",
} as const;

export default function ModelAccessEntry(
  props: ComponentProps<typeof ModelAccessSettings>,
) {
  const { busy, providersVisit } = useContext(SettingsNavigationContext);
  const all = useSyncExternalStore(subscribeConnections, readConnections);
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
  const chooser = page === "add" || (page === "home" && !connections.length);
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
      {page === "home" && connections.length > 0 && (
        <SavedModelConnections
          active={props.active !== false}
          connections={connections}
          onAdd={() => {
            setMethod(undefined);
            setPage("add");
          }}
          onConfigure={configure}
          onModels={models}
        />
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
            连接 AI 提供商
          </h2>
          <p className="settings-section-intro">
            选择接入方式，连接你已有的模型或账号。
          </p>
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
          <p className="model-entry-preset-bar" data-pencil-node="S29wzV" role="note">
            常用服务商可在上方渠道中手动接入；一键预设入口尚未接线。
          </p>
          <small>密钥默认隐藏；仅在你点击测试时发送检测请求。</small>
        </section>
      )}
    </>
  );
}
