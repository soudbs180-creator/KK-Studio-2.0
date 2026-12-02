import { useEffect, useRef, useState } from "react";
import {
  MODEL_ACCESS_CHANNELS,
  type ModelAccessChannel,
} from "../../domain/modelAccessChannels.ts";
import {
  applyOnboardingTransition,
  evaluateOnboardingGate,
  type OnboardingEvent,
} from "../../domain/onboardingState.ts";
import {
  createOnboardingRepository,
  ONBOARDING_STORAGE_KEY,
} from "../../runtime/onboardingStore.ts";
import { Button, Modal } from "../ui";
import { FirstRunGuideShell } from "./FirstRunGuideShell.tsx";
import "./first-run-model-access.css";

const repository = createOnboardingRepository();
const channelIcons = {
  api: "plug",
  cli: "terminal",
  local: "hard-drive",
  oauth: "user-round",
} as const;

function entryButtonLabel(rerun: boolean, resume: boolean): string {
  if (rerun) return "重新运行接入引导";
  return resume ? "继续接入引导" : "连接你的 AI";
}

function ChannelOptionList({
  rerun,
  onSelectApi,
  onOpenChannel,
}: {
  rerun: boolean;
  onSelectApi: () => void;
  onOpenChannel: (channel: ModelAccessChannel) => void;
}) {
  return (
    <div className="model-guide-options" data-pencil-node="S0tP2">
      {MODEL_ACCESS_CHANNELS.map((channel) => (
        <Button
          key={channel.id}
          variant={rerun ? "secondary" : "ghost"}
          heightTier={rerun ? "32px" : "44px"}
          className={rerun ? undefined : "first-run-guide-channel"}
          prefixIcon={rerun ? undefined : channelIcons[channel.id]}
          suffixIcon={rerun ? undefined : "chevron-right"}
          aria-label={channel.title}
          aria-description={rerun ? undefined : channel.desc}
          onClick={() =>
            !rerun && channel.id === "api"
              ? onSelectApi()
              : onOpenChannel(channel.id)
          }
        >
          {channel.title}
          {!rerun && (
            <span className="first-run-guide-channel-desc">{channel.desc}</span>
          )}
        </Button>
      ))}
    </div>
  );
}

function GuideFooterActions({
  rerun,
  apiStep,
  apiBusy,
  onBack,
  onDefer,
  onComplete,
}: {
  rerun: boolean;
  apiStep: boolean;
  apiBusy: boolean;
  onBack: () => void;
  onDefer: () => void;
  onComplete: () => void;
}) {
  return (
    <div className="model-guide-actions">
      <Button
        variant={rerun ? "secondary" : "ghost"}
        heightTier="44px"
        disabled={apiBusy}
        prefixIcon={apiStep ? "arrow-left" : undefined}
        onClick={apiStep ? onBack : onDefer}
      >
        {apiStep ? "返回接入方式" : "稍后设置"}
      </Button>
      <Button
        variant={apiStep ? "ghost" : "primary"}
        heightTier="44px"
        disabled={apiBusy}
        suffixIcon={apiStep ? "chevron-right" : undefined}
        onClick={onComplete}
      >
        进入工作区
      </Button>
    </div>
  );
}

export default function FirstRunModelAccess({
  onChoose,
  rerun = false,
  disabled = false,
}: {
  onChoose: (channel: ModelAccessChannel) => void;
  rerun?: boolean;
  disabled?: boolean;
}) {
  const [config, setConfig] = useState(repository.read);
  const [step, setStep] = useState<"channels" | "api" | null>(null);
  const [apiVisited, setApiVisited] = useState(false);
  const [apiBusy, setApiBusy] = useState(false);
  const [error, setError] = useState("");
  const gate = evaluateOnboardingGate(config.state, "first_open");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const apiStep = step === "api";

  useEffect(() => {
    const sync = () => setConfig(repository.read());
    const storage = (event: StorageEvent) => {
      if (event.key === ONBOARDING_STORAGE_KEY) sync();
    };
    window.addEventListener("storage", storage);
    const dispose = repository.subscribe(sync);
    return () => {
      dispose();
      window.removeEventListener("storage", storage);
    };
  }, []);

  useEffect(() => {
    if (step) headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  function move(event: OnboardingEvent) {
    const current = repository.read();
    const next = applyOnboardingTransition(current, event);
    if (!next.transition.changed) return false;
    const result = repository.write(next.config, current.revision);
    setConfig(result.config);
    setError(result.code !== "ok" ? "引导进度无法保存，请重试。" : "");
    return result.code === "ok";
  }

  function closeGuide() {
    setStep(null);
    setApiVisited(false);
    setApiBusy(false);
    setError("");
  }

  function openChannel(channel: ModelAccessChannel) {
    closeGuide();
    onChoose(channel);
  }

  function backToChannels() {
    if (!apiBusy) {
      setError("");
      setStep("channels");
    }
  }

  function begin() {
    if (disabled) return;
    const current = repository.read().state;
    if (
      current === "in_progress" ||
      move(current === "done" ? "rerun" : "start")
    )
      setStep("channels");
  }

  const hidden =
    !step && !rerun && (disabled || !gate.show || config.state === "deferred");
  if (hidden) return null;

  const guideActions = (
    <GuideFooterActions
      rerun={rerun}
      apiStep={apiStep}
      apiBusy={apiBusy}
      onBack={backToChannels}
      onDefer={() => {
        if (move("defer")) closeGuide();
      }}
      onComplete={() => {
        if (move("complete")) closeGuide();
      }}
    />
  );

  const channelOptions = (
    <ChannelOptionList
      rerun={rerun}
      onSelectApi={() => {
        setApiVisited(true);
        setStep("api");
      }}
      onOpenChannel={openChannel}
    />
  );

  return (
    <>
      <div
        className={rerun ? "model-guide-reopen" : "first-run-entry"}
        data-pencil-node={rerun ? undefined : "fU55f"}
      >
        <Button
          variant="secondary"
          heightTier="44px"
          disabled={disabled}
          onClick={begin}
        >
          {entryButtonLabel(rerun, gate.resume)}
        </Button>
        {!rerun && (
          <Button variant="ghost" onClick={() => move("defer")}>
            稍后设置
          </Button>
        )}
        {error && !step && <p role="alert">{error}</p>}
      </div>
      <Modal
        isOpen={step !== null}
        onClose={apiStep ? backToChannels : closeGuide}
        title={apiStep ? "连接 API 服务" : "连接你的 AI"}
        className={rerun ? "model-guide-dialog" : "first-run-guide"}
        chrome={rerun}
        footer={rerun ? guideActions : undefined}
      >
        {rerun ? (
          <>
            <p>选择接入方式，连接你已有的模型或账号。</p>
            {channelOptions}
            {error && <p role="alert">{error}</p>}
          </>
        ) : (
          <FirstRunGuideShell
            apiStep={apiStep}
            apiVisited={apiVisited}
            headingRef={headingRef}
            error={error}
            channelOptions={channelOptions}
            guideActions={guideActions}
            setApiBusy={setApiBusy}
            onOpenGoogle={() => openChannel("api")}
          />
        )}
      </Modal>
    </>
  );
}
