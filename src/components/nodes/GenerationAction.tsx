import BrandLogo from "../BrandLogo";
import UiIcon from "../UiIcon";
import AgentActionButton from "../AgentActionButton";
import { useSpeechInput } from "../../features/speech/index.ts";

type Generation = {
  phase: "idle" | "loading" | "success" | "error" | "cancelled" | "offline";
  message: string;
  available: boolean;
  cancel: () => void;
  mode?: "provider";
  kind?: "image" | "text" | "video" | "audio";
  configure?: () => void;
  queryOnly?: boolean;
};
export function GenerationAction({
  generation,
  label,
  onRun,
  voiceDraft,
}: {
  generation: Generation;
  label: string;
  onRun: () => void;
  voiceDraft?: { prompt: string; update: (prompt: string) => void };
}) {
  const loading = generation.phase === "loading";
  const voice = useSpeechInput({
    value: voiceDraft?.prompt ?? "",
    onChange: (prompt) => voiceDraft?.update(prompt),
    enabled: Boolean(voiceDraft && !loading && !generation.queryOnly),
    maxLength: 4000,
  });
  if (voiceDraft) {
    return (
      <AgentActionButton
        className="canvas-image-send"
        state={loading ? "executing" : "idle"}
        hasDraft={
          !loading && Boolean(voiceDraft.prompt.trim() || generation.queryOnly)
        }
        disabled={!generation.available}
        title={generation.available ? undefined : generation.message}
        aria-label={
          loading
            ? `取消${label}生成`
            : generation.queryOnly
              ? `查询${label}任务`
              : `生成${label}`
        }
        holdToRecord={
          voice.supported && !generation.queryOnly
            ? {
                start: voice.start,
                stop: voice.stop,
                recording: voice.state !== "off",
              }
            : undefined
        }
        onSend={onRun}
        onPause={generation.cancel}
      />
    );
  }
  return (
    <button
      className="generate-button"
      aria-label={
        loading
          ? `取消${label}生成`
          : generation.queryOnly
            ? `查询${label}任务`
            : `生成${label}`
      }
      disabled={!generation.available}
      title={
        generation.available
          ? generation.queryOnly
            ? "只查询已受理任务，不会重新生成"
            : `使用已配置连接生成并保存${label}`
          : generation.message
      }
      onClick={loading ? generation.cancel : onRun}
    >
      <span className="cost-logo" aria-hidden="true">
        <BrandLogo variant="credit" />
      </span>
      <b>{loading ? "取消" : generation.queryOnly ? "查询" : "生成"}</b>
      <UiIcon name="arrow-up" size={16} />
    </button>
  );
}
export function GenerationStatus({ generation }: { generation: Generation }) {
  if (generation.phase === "idle" && generation.available) return null;
  const isLoading = generation.phase === "loading";
  return (
    <div
      className="local-generation-status"
      data-phase={generation.phase}
      data-pencil-node={isLoading ? "yMv6D" : undefined}
      role="status"
    >
      <div className="local-generation-status-row">
        <span>{generation.message}</span>
        {generation.configure && (
          <button type="button" onClick={generation.configure}>
            前往模型设置
          </button>
        )}
      </div>
      {isLoading && (
        <>
          <div className="local-generation-preview" data-pencil-node="Wa3oP">
            <UiIcon name="loading" size={16} />
            <small className="local-generation-skeleton-note">
              等待模型返回结果
            </small>
          </div>
          <div
            className="local-generation-progress-track"
            role="progressbar"
            aria-label="生成进度"
          >
            <span className="local-generation-progress-bar" />
          </div>
        </>
      )}
    </div>
  );
}
