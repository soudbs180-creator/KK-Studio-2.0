import { useState } from "react";
import type { CreationDraft } from "../features/creation/index.ts";
import type { ModelSelection } from "../domain/modelSelection.ts";
import { audioMediaSchema } from "../../packages/creation-contracts/media.ts";
import { useModelCapabilityUpdates } from "../runtime/modelCapabilityUpdates.ts";
import { availableAudioVoices } from "../features/creation/index.ts";

type VoiceMedia = Extract<
  NonNullable<CreationDraft["media"]>,
  { kind: "audio" }
>;

export default function VoiceParameters({
  selection,
  audio,
  onChange,
}: {
  selection: ModelSelection;
  audio: VoiceMedia;
  onChange: (value: VoiceMedia) => void;
}) {
  const [query, setQuery] = useState("");
  const [failedSample, setFailedSample] = useState("");
  const [language, setLanguage] = useState("");
  const voices = useModelCapabilityUpdates(selection, (route) =>
    availableAudioVoices(route.connectionId, route.model),
  );
  const languages = [...new Set(voices.flatMap((v) => v.languages))];
  const matches = voices.filter(
    (v) =>
      (!language || v.languages.includes(language)) &&
      (v.name + " " + v.id).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const selected = matches.find((v) => v.id === audio.voice);
  return (
    <div
      role="dialog"
      aria-label="语音参数选项"
      data-pencil-node="Sdxrm"
      className="node-popover parameter-menu"
    >
      <label>
        搜索音色
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {languages.length > 0 && (
        <label>
          语言
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option value="">全部语言</option>
            {languages.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
      )}
      <label>
        音色
        <select
          value={selected?.id ?? ""}
          disabled={!matches.length}
          onChange={(e) => onChange({ ...audio, voice: e.target.value })}
        >
          {!selected && (
            <option value="" disabled>
              选择音色
            </option>
          )}
          {matches.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
      </label>
      {!matches.length && <span role="status">没有匹配的音色</span>}
      {selected?.sampleUrl && (
        <audio
          key={selected.sampleUrl}
          aria-label={`试听 ${selected.name}`}
          controls
          preload="none"
          src={selected.sampleUrl}
          onPlaying={() => setFailedSample("")}
          onError={() => setFailedSample(selected.sampleUrl!)}
        />
      )}
      {selected?.sampleUrl && failedSample === selected.sampleUrl && (
        <span role="status">样音加载失败，请检查此音色的样音地址。</span>
      )}
      <label>
        格式
        <select
          value={audio.format}
          onChange={(event) =>
            onChange({
              ...audio,
              format: audioMediaSchema.shape.format.parse(event.target.value),
            })
          }
        >
          {audioMediaSchema.shape.format.options.map((format) => (
            <option key={format} value={format}>
              {format.toUpperCase()}
            </option>
          ))}
        </select>
      </label>
      <label>
        语速 {audio.speed}×
        <input
          type="range"
          min="0.25"
          max="4"
          step="0.05"
          value={audio.speed}
          onChange={(event) =>
            onChange({ ...audio, speed: event.target.valueAsNumber })
          }
        />
      </label>
    </div>
  );
}
