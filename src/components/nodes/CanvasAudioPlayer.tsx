import { useRef, useState } from "react";
import UiIcon from "../UiIcon";
import { useCanvasMediaContent } from "../canvas/useCanvasMediaContent";

const waveform = [
  14, 28, 42, 22, 36, 46, 30, 18, 40, 44, 26, 34, 48, 22, 18, 36, 28, 32, 16,
  30,
];
function clock(seconds: number) {
  const value = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}
export default function CanvasAudioPlayer({
  source,
  title,
  unavailable = false,
  onReady,
  onError,
}: {
  source?: string;
  title: string;
  unavailable?: boolean;
  onReady?: (ready: boolean) => void;
  onError?: () => void;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const report = useCanvasMediaContent(audio, source, onReady);
  return (
    <div
      className="canvas-audio-player"
      data-pencil-node="HW4VZ"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <audio
        ref={audio}
        src={source}
        hidden
        preload="metadata"
        onLoadedMetadata={() => {
          report();
          setDuration(audio.current?.duration ?? 0);
        }}
        onTimeUpdate={() => setTime(audio.current?.currentTime ?? 0)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => {
          onReady?.(false);
          onError?.();
        }}
      />
      <div className="canvas-audio-wave" aria-hidden="true">
        {waveform.map((height, index) => (
          <i key={index} style={{ height: `${(height / 48) * 100}%` }} />
        ))}
      </div>
      <div className="canvas-audio-controls">
        <span>
          {clock(time)} / {clock(duration)}
        </span>
        <button
          type="button"
          className="canvas-audio-play"
          disabled={unavailable}
          aria-label={`${playing ? "暂停" : "播放"}${title}`}
          onClick={() => {
            if (!audio.current) return;
            if (audio.current.paused)
              void audio.current.play().catch(() => onError?.());
            else audio.current.pause();
          }}
        >
          <UiIcon name={playing ? "pause" : "play"} size={16} />
        </button>
        <a href={source} download={title} aria-label={`下载${title}`}>
          <UiIcon name="download" size={16} />
        </a>
      </div>
    </div>
  );
}
