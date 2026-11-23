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
import ModelProviderSettings from "./ModelProviderSettings";
import "./first-run-model-access.css";

const repository = createOnboardingRepository();
const channelIcons = {
  api: "plug",
  cli: "terminal",
  local: "hard-drive",
  oauth: "user-round",
} as const;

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
    if (result.code !== "ok") {
      setError("引导进度无法保存，请重试。");
      return false;
    }
    setError("");
    return true;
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
    if (apiBusy) return;
    setError("");
    setStep("channels");
  }

  if (
    !step &&
    !rerun &&
    (disabled || !gate.show || config.state === "deferred")
  )
    return null;
  const guideActions = (
    <div className="model-guide-actions">
      <Button
        variant={rerun ? "secondary" : "ghost"}
        heightTier="44px"
        disabled={apiBusy}
        prefixIcon={apiStep ? "arrow-left" : undefined}
        onClick={
          apiStep
            ? backToChannels
            : () => {
                if (move("defer")) closeGuide();
              }
        }
      >
        {apiStep ? "返回接入方式" : "稍后设置"}
      </Button>
      <Button
        variant={apiStep ? "ghost" : "primary"}
        heightTier="44px"
        disabled={apiBusy}
        suffixIcon={apiStep ? "chevron-right" : undefined}
        onClick={() => {
          if (move("complete")) closeGuide();
        }}
      >
        进入工作区
      </Button>
    </div>
  );
  const channelOptions = (
    <div className="model-guide-options" data-pencil-node="QuXjP">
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
          onClick={() => {
            if (!rerun && channel.id === "api") {
              setApiVisited(true);
              setStep("api");
            } else {
              openChannel(channel.id);
            }
          }}
        >
          {channel.title}
          {!rerun && (
            <span className="first-run-guide-channel-desc">{channel.desc}</span>
          )}
        </Button>
      ))}
    </div>
  );

  return (
    <>
      <div className={rerun ? "model-guide-reopen" : "first-run-entry"}>
        <Button
          variant="secondary"
          heightTier="44px"
          disabled={disabled}
          onClick={begin}
        >
          {rerun
            ? "重新运行接入引导"
            : gate.resume
              ? "继续接入引导"
              : "连接你的 AI"}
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
          <div
            className="kk-modal-shell first-run-guide-shell"
            data-pencil-node={apiStep ? "DbvU4" : "n90sL"}
          >
            <header className="first-run-guide-top">
              <span>KK Design</span>
              <span>{apiStep ? "配置接入" : "欢迎使用"}</span>
            </header>
            <div className="first-run-guide-body">
              {!apiStep && (
                <div className="first-run-guide-content">
                  <h2 ref={headingRef} tabIndex={-1}>
                    连接你的 AI，
                    <br />
                    开始创作。
                  </h2>
                  <p>选择接入方式，连接你已有的模型或账号。</p>
                  {channelOptions}
                </div>
              )}
              {apiVisited && (
                <div className="first-run-api" hidden={!apiStep}>
                  <div className="first-run-guide-content">
                    <div className="first-run-api-heading">
                      <h2 ref={apiStep ? headingRef : undefined} tabIndex={-1}>
                        连接 API 服务
                      </h2>
                      <p>
                        填写服务地址，按需提供 API
                        Key。保存后可在设置中管理这个连接。
                      </p>
                    </div>
                    <ModelProviderSettings
                      onboarding
                      newConnection
                      active={apiStep}
                      onBusyChange={setApiBusy}
                      onOpenGoogle={() => openChannel("api")}
                    />
                  </div>
                </div>
              )}
            </div>
            <footer className="first-run-guide-footer">
              {error && <p role="alert">{error}</p>}
              {guideActions}
            </footer>
          </div>
        )}
      </Modal>
    </>
  );
}
