import { useState } from "react";
import type { CreationDraft } from "../features/creation/index.ts";
import type { ModelSelection } from "../domain/modelSelection.ts";
import type { SkillRecord } from "../features/skills/index.ts";
import {
  audioMediaSchema,
  defaultAudioMedia,
  defaultVideoMedia,
  videoMediaSchema,
} from "../../packages/creation-contracts/media.ts";
import {
  imageSizeOptions,
  useImageModelCapabilities,
} from "../features/models/index.ts";
import CreationParameterControl from "./nodes/CreationParameterControl";
import GenerationCount from "./nodes/GenerationCount";
import ComposerExtensionsMenu from "./ComposerExtensionsMenu";
import { StartModePicker } from "./StartComposerModes";
import type { useComposerMenus } from "./useComposerMenus";
import UiIcon from "./UiIcon";
import { useModelCapabilityUpdates } from "../runtime/modelCapabilityUpdates.ts";
import { availableAudioVoices } from "../features/creation/index.ts";

export interface StartMediaControlsProps {
  placement: "left" | "right";
  draft: CreationDraft;
  selection: ModelSelection;
  menus: ReturnType<typeof useComposerMenus>;
  disabled: boolean;
  onChange: (patch: Partial<CreationDraft>) => void;
  onSelectModel: (selection: ModelSelection) => void;
  skills: SkillRecord[];
  onApplySkill?: (record: SkillRecord) => string;
  onOpen: (id: string) => void;
  onStatus: (message: string) => void;
}

/** Figma 619:3412 media tools; 619:3416 keeps the conversation tools. */
export default function StartMediaControls(props: StartMediaControlsProps) {
  const { placement, draft, selection, menus, disabled, onChange } = props;
  const media = draft.kind !== "text";
  const capabilities = useImageModelCapabilities({
    ...selection,
    source: selection.source === "api" ? "api" : "codex",
  });
  if (placement === "right") {
    return media ? (
      <GenerationCount
        disabled={disabled}
        maxCount={
          selection.source !== "api"
            ? 4
            : draft.kind === "image"
              ? Math.min(8, capabilities.maxGenerationCount ?? 8)
              : 8
        }
        value={String(draft.outputCount)}
        open={menus.countMenuOpen}
        onToggle={() => menus.toggleMenu("count")}
        onChange={(value) => {
          onChange({ outputCount: Number(value) });
          menus.closeMenus();
        }}
      />
    ) : (
      <StartModePicker
        draft={draft}
        open={menus.modeMenuOpen}
        onToggle={() => menus.toggleMenu("mode")}
        onSelect={(approvalMode) => {
          onChange({ approvalMode });
          menus.closeMenus();
        }}
      />
    );
  }
  if (!media)
    return (
      <div className="start-resource-picker composer-ext composer-ext-skill">
        <button
          type="button"
          className="start-tool-button"
          aria-haspopup="menu"
          aria-expanded={menus.skillMenuOpen}
          title="扩展"
          onClick={() => menus.toggleMenu("skill")}
        >
          <UiIcon name="puzzle" size={16} />
          <span>扩展</span>
        </button>
        {menus.skillMenuOpen && (
          <ComposerExtensionsMenu
            skills={props.skills}
            onApplySkill={(record) => {
              const message = props.onApplySkill?.(record);
              menus.closeMenus();
              props.onStatus(message ?? "当前草稿不可用，未应用技能。");
            }}
            onOpen={(id) => {
              menus.closeMenus();
              props.onOpen(id);
            }}
          />
        )}
      </div>
    );
  if (draft.kind === "audio") {
    const audio =
      draft.media?.kind === "audio"
        ? draft.media
        : audioMediaSchema.parse(defaultAudioMedia);
    return (
      <div className="control-anchor" data-control="params">
        <button
          type="button"
          className="param-button"
          disabled={disabled}
          aria-label="语音参数"
          aria-haspopup="dialog"
          aria-expanded={menus.parameterMenuOpen}
          onClick={() => menus.toggleMenu("params")}
        >
          {audio.voice} · {audio.format.toUpperCase()} · {audio.speed}×
        </button>
        {menus.parameterMenuOpen && (
          <VoiceParameters
            selection={props.selection}
            audio={audio}
            onChange={(media) => onChange({ media })}
          />
        )}
      </div>
    );
  }
  if (draft.kind !== "image" && draft.kind !== "video") return null;
  const video =
    draft.media?.kind === "video"
      ? draft.media
      : videoMediaSchema.parse(defaultVideoMedia);
  return (
    <CreationParameterControl
      disabled={disabled}
      kind={draft.kind}
      model={selection.model}
      selection={selection}
      open={menus.parameterMenuOpen}
      onToggle={() => menus.toggleMenu("params")}
      parameters={{
        imageSize: draft.imageSize,
        ratio:
          draft.kind === "video"
            ? video.aspectRatio
            : (imageSizeOptions(capabilities.declaration).find(
                (option) => option.size === draft.imageSize,
              )?.ratio ?? "自适应"),
        quality: draft.kind === "video" ? video.resolution : "自适应",
        duration: String(video.duration),
        count: String(draft.outputCount),
        soundEnabled: video.audio === true,
      }}
      onModelChange={(_model, choice) => {
        if (choice) props.onSelectModel(choice);
      }}
      onChange={(patch) => {
        if (draft.kind === "image") onChange({ imageSize: patch.imageSize });
        else {
          const parsed = videoMediaSchema.safeParse({
            ...video,
            aspectRatio: patch.ratio ?? video.aspectRatio,
            resolution: patch.quality ?? video.resolution,
            duration: Number(patch.duration ?? video.duration),
          });
          if (parsed.success) onChange({ media: parsed.data });
          else props.onStatus("视频参数不受当前连接支持，原参数已保留。");
        }
      }}
    />
  );
}

type VoiceMedia = Extract<
  NonNullable<CreationDraft["media"]>,
  { kind: "audio" }
>;

function VoiceParameters({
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
