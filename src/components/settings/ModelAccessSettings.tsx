import CliConnectionForm from "./CliConnectionForm";
import { Button } from "../ui";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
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

import {
  ApiMethodTabs,
  ChannelSegmentedNav,
  type ApiMethod,
} from "./ModelAccessTabs.tsx";

function initialApiMethod(connection?: ProviderConnection): ApiMethod {
  return connection && providerChannel(connection) === "relay"
    ? "relay"
    : "official";
}

function resolveIntroChannel(
  currentChannel: ModelAccessChannel,
  apiMethod: ApiMethod,
) {
  if (currentChannel === "api") {
    return API_METHODS.find((entry) => entry.id === apiMethod)!;
  }
  return (
    MODEL_ACCESS_CHANNELS.find((entry) => entry.id === currentChannel) ??
    MODEL_ACCESS_CHANNELS[0]
  );
}

function useGoogleOfficialFocus(
  focusGoogle: boolean,
  googleOfficialVisible: boolean,
  googlePanel: RefObject<HTMLElement>,
  clearFocus: () => void,
) {
  useEffect(() => {
    if (!focusGoogle || !googleOfficialVisible) return;
    googlePanel.current?.scrollIntoView({ block: "nearest" });
    googlePanel.current
      ?.querySelector<HTMLInputElement>("#google-key")
      ?.focus({ preventScroll: true });
    clearFocus();
  }, [focusGoogle, googleOfficialVisible, googlePanel, clearFocus]);
}

function CliChannelSection({
  seen,
  active,
  currentChannel,
  initialMethod,
  initialConnection,
  onClose,
  fallbackClose,
  onFeedback,
  onBusyChange,
}: {
  seen: boolean;
  active: boolean;
  currentChannel: ModelAccessChannel;
  initialMethod: ModelAccessChannel;
  initialConnection?: ProviderConnection;
  onClose?: () => void;
  fallbackClose: () => void;
  onFeedback: (message: string) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  if (!seen) return null;
  const isInitialCli = initialMethod === "cli";
  return (
    <section
      id="channel-panel-cli"
      role="tabpanel"
      hidden={currentChannel !== "cli"}
      className="channel-panel-view"
    >
      <CliConnectionForm
        active={active && currentChannel === "cli"}
        connection={isInitialCli ? initialConnection : undefined}
        onClose={isInitialCli && onClose ? onClose : fallbackClose}
        onFeedback={onFeedback}
        onBusyChange={onBusyChange}
      />
    </section>
  );
}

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
  const [apiMethod, setApiMethod] = useState<ApiMethod>(() =>
    initialApiMethod(initialConnection),
  );
  const [apiSaving, setApiSaving] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [cliBusy, setCliBusy] = useState(false);
  const [focusGoogle, setFocusGoogle] = useState(false);
  const busy = apiSaving || googleBusy || cliBusy;
  useLayoutEffect(() => setBusy(active && busy), [active, busy, setBusy]);
  const googlePanel = useRef<HTMLElement>(null);
  const googleOfficialVisible =
    currentChannel === "api" && apiMethod === "official";
  useGoogleOfficialFocus(focusGoogle, googleOfficialVisible, googlePanel, () =>
    setFocusGoogle(false),
  );

  const seenCli = useRef(false);
  if (currentChannel === "cli") seenCli.current = true;
  const previousChannel = useRef(initialMethod);
  if (currentChannel !== "cli") previousChannel.current = currentChannel;
  const apiVisible = currentChannel === "api" || currentChannel === "local";
  const apiChannel = useRef<ApiMethod | "local">("official");
  if (apiVisible)
    apiChannel.current = currentChannel === "local" ? "local" : apiMethod;

  function jumpToGoogleOfficial() {
    if (busy) return;
    setCurrentChannel("api");
    setApiMethod("official");
    setFocusGoogle(true);
  }

  return (
    <div className="model-access-settings ccswitch-layout">
      <div>
        <Button
          className="model-access-overview-back"
          variant="ghost"
          disabled={busy}
          onClick={onClose}
        >
          返回模型接入
        </Button>
        {active && (
          <h2 className="settings-page-title" id="settings-section-title">
            {initialConnection?.displayName ?? "模型接入"}
          </h2>
        )}
        <ChannelSegmentedNav
          currentChannel={currentChannel}
          busy={busy}
          onSelect={setCurrentChannel}
        />
        <main className="model-access-main-content">
          <CliChannelSection
            seen={seenCli.current}
            active={active}
            currentChannel={currentChannel}
            initialMethod={initialMethod}
            initialConnection={initialConnection}
            onClose={onClose}
            fallbackClose={() => setCurrentChannel(previousChannel.current)}
            onFeedback={onFeedback}
            onBusyChange={setCliBusy}
          />
          <div hidden={currentChannel === "cli"}>
            {currentChannel === "api" && (
              <ApiMethodTabs
                apiMethod={apiMethod}
                busy={busy}
                onSelect={setApiMethod}
              />
            )}
            <ChannelPanelIntro
              channel={resolveIntroChannel(currentChannel, apiMethod)}
            />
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
                onOpenGoogle={jumpToGoogleOfficial}
                onFeedback={onFeedback}
              />
              <section
                ref={googlePanel}
                hidden={!googleOfficialVisible}
                className="google-connection-subgroup inset-grouped-card"
                aria-label="Google API"
              >
                <GoogleConnectionSettings
                  mode="api-key"
                  active={active && googleOfficialVisible}
                  onBusyChange={setGoogleBusy}
                  onFeedback={onFeedback}
                />
              </section>
            </section>
            {currentChannel === "oauth" && (
              <section
                id="channel-panel-oauth"
                role="tabpanel"
                className="channel-panel-view"
              >
                <OAuthAccessPanel
                  hidden={false}
                  onOpenGoogleApi={jumpToGoogleOfficial}
                  onOpenCli={() => {
                    if (!busy) setCurrentChannel("cli");
                  }}
                  onFeedback={onFeedback}
                />
              </section>
            )}
          </div>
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
