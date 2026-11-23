import CliConnectionForm from "./CliConnectionForm";
import { Button } from "../ui";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSettingsNavigationBusy } from "./useSettingsBusy";
import ModelAccessApiPanel from "./ModelAccessApiPanel";
import GoogleConnectionSettings from "./GoogleConnectionSettings";
import OAuthAccessPanel from "./OAuthAccessPanel";
import type { LocalWorkflowAccess } from "./LocalWorkflowSettings";
import GatewayConsole from "./GatewayConsole";
import ChannelPanelIntro from "./ChannelPanelIntro";
import {
  MODEL_ACCESS_CHANNELS,
  API_METHODS,
  type ModelAccessChannel,
} from "../../domain/modelAccessChannels.ts";
import FirstRunModelAccess from "./FirstRunModelAccess.tsx";
import type { ProviderConnection } from "../../domain/providerConnections";
import { providerChannel } from "../../domain/modelChannels";
type ApiMethod = (typeof API_METHODS)[number]["id"];

export default function ModelAccessSettings({
  onFeedback,
  active = true,
  initialMethod = "api",
  workflows,
  initialConnection,
  newConnection = false,
  onClose,
}: {
  onFeedback: (message: string) => void;
  active?: boolean;
  initialMethod?: ModelAccessChannel;
  initialConnection?: ProviderConnection;
  newConnection?: boolean;
  workflows: LocalWorkflowAccess;
  onClose?: () => void;
}) {
  const setBusy = useSettingsNavigationBusy();
  const [currentChannel, setCurrentChannel] = useState(initialMethod);
  const [apiMethod, setApiMethod] = useState<ApiMethod>(
    initialConnection && providerChannel(initialConnection) === "relay"
      ? "relay"
      : "official",
  );
  const [apiSaving, setApiSaving] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [cliBusy, setCliBusy] = useState(false);
  const [focusGoogle, setFocusGoogle] = useState(false);
  const busy = apiSaving || googleBusy || cliBusy;
  useLayoutEffect(() => setBusy(active && busy), [active, busy, setBusy]);
  const googlePanel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!focusGoogle || currentChannel !== "api" || apiMethod !== "official")
      return;
    googlePanel.current?.scrollIntoView({ block: "nearest" });
    googlePanel.current
      ?.querySelector<HTMLInputElement>("#google-key")
      ?.focus({ preventScroll: true });
    setFocusGoogle(false);
  }, [focusGoogle, currentChannel, apiMethod]);
  const channelInfo =
    MODEL_ACCESS_CHANNELS.find((entry) => entry.id === currentChannel) ??
    MODEL_ACCESS_CHANNELS[0];
  const seenCli = useRef(false);
  if (currentChannel === "cli") seenCli.current = true;
  const previousChannel = useRef(initialMethod);
  if (currentChannel !== "cli") previousChannel.current = currentChannel;
  const cliActive = active && currentChannel === "cli";
  const apiVisible = currentChannel === "api" || currentChannel === "local";
  const apiChannel = useRef<ApiMethod | "local">("official");
  if (apiVisible)
    apiChannel.current = currentChannel === "local" ? "local" : apiMethod;

  return (
    <div className="model-access-settings ccswitch-layout">
      {seenCli.current && (
        <div hidden={currentChannel !== "cli"}>
          <CliConnectionForm
            active={cliActive}
            connection={initialMethod === "cli" ? initialConnection : undefined}
            onClose={
              initialMethod === "cli" && onClose
                ? onClose
                : () => setCurrentChannel(previousChannel.current)
            }
            onFeedback={onFeedback}
            onBusyChange={setCliBusy}
          />
        </div>
      )}
      <div hidden={currentChannel === "cli"}>
        <Button
          className="model-access-overview-back"
          variant="ghost"
          disabled={busy}
          onClick={onClose}
        >
          返回模型接入
        </Button>
        {active && currentChannel !== "cli" && (
          <h2 className="settings-page-title" id="settings-section-title">
            {initialConnection?.displayName ?? "模型接入"}
          </h2>
        )}
        <nav className="model-access-channel-nav" aria-label="模型接入渠道导航">
          <div
            className="channel-segmented-tabs"
            role="tablist"
            aria-label="4 大模型接入渠道"
            data-pencil-node="QuXjP"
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
                  if (!busy) setCurrentChannel(ch.id);
                }}
              >
                <span className="tab-label">{ch.label}</span>
              </button>
            ))}
          </div>
        </nav>
        <main className="model-access-main-content">
          {currentChannel === "api" && (
            <div
              className="cli-tool-subnav"
              role="tablist"
              aria-label="API 服务类型"
            >
              {API_METHODS.map((method) => (
                <button
                  key={method.id}
                  type="button"
                  role="tab"
                  className={`cli-subtab-btn ${apiMethod === method.id ? "is-active" : ""}`}
                  aria-selected={apiMethod === method.id}
                  aria-controls="channel-panel-api"
                  disabled={busy}
                  onClick={() => setApiMethod(method.id)}
                >
                  {method.label} {method.badge}
                </button>
              ))}
            </div>
          )}
          <ChannelPanelIntro
            channel={
              currentChannel === "api"
                ? API_METHODS.find((entry) => entry.id === apiMethod)!
                : channelInfo
            }
          />
          {/* 1. Official, 2. Relay, 5. Local */}
          {
            <section
              id={`channel-panel-${currentChannel === "local" ? "local" : "api"}`}
              hidden={!apiVisible}
              role="tabpanel"
              className="channel-panel-view"
            >
              <ModelAccessApiPanel
                initialConnection={initialConnection}
                newConnection={newConnection}
                method={apiChannel.current}
                active={active && apiVisible}
                workflows={workflows}
                onBusyChange={setApiSaving}
                onOpenGoogle={() => {
                  if (busy) return;
                  setApiMethod("official");
                  setFocusGoogle(true);
                }}
                onFeedback={onFeedback}
              />
              {
                <section
                  ref={googlePanel}
                  hidden={currentChannel !== "api" || apiMethod !== "official"}
                  className="google-connection-subgroup inset-grouped-card"
                  aria-label="Google API"
                >
                  <GoogleConnectionSettings
                    mode="api-key"
                    active={
                      active &&
                      currentChannel === "api" &&
                      apiMethod === "official"
                    }
                    onBusyChange={setGoogleBusy}
                    onFeedback={onFeedback}
                  />
                </section>
              }
            </section>
          }
          {/* 3. OAuth */}
          {currentChannel === "oauth" && (
            <section
              id="channel-panel-oauth"
              role="tabpanel"
              className="channel-panel-view"
            >
              <OAuthAccessPanel hidden={false} />
            </section>
          )}
        </main>
        {currentChannel === "api" && (
          <details className="model-access-advanced">
            <summary>接入引导与网关</summary>
            <FirstRunModelAccess
              rerun
              disabled={busy}
              onChoose={setCurrentChannel}
            />
            <GatewayConsole />
          </details>
        )}
      </div>
    </div>
  );
}
