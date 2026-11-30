import { useEffect, useLayoutEffect, useState } from "react";
import CreationModelPicker from "./CreationModelPicker";
import ModelVariantControl from "../ModelVariantControl";
import CanvasCardHeader from "./CanvasCardHeader";
import AudioUploadBody from "./AudioUploadBody";
import CanvasComposerShell from "../canvas/CanvasComposerShell";
import type {
  CanvasCollectionItem,
  NodeEditingProps,
} from "../../domain/canvasItems";
import { CANVAS_KIND_LABELS } from "../../domain/canvasItems";
import { GenerationAction, GenerationStatus } from "./GenerationAction";
import { useCanvasImageGeneration } from "../../features/creation/index.ts";

const TEXT_MODES = [
  {
    value: "prompt",
    label: "提示词生成",
    instruction: "请根据以下主题编写可直接使用的生成提示词：",
  },
  {
    value: "script",
    label: "剧本生成",
    instruction: "请根据以下主题编写包含场景、动作和对白的剧本：",
  },
  {
    value: "plan",
    label: "策划案生成",
    instruction: "请根据以下主题编写包含目标、方案和执行步骤的策划案：",
  },
  { value: "custom", label: "自己编写内容", instruction: "" },
] as const;

function resolvePromptPencilNode(kind: string): string {
  return kind === "audio" ? "QBdP4" : "xbkrQ";
}

export default function PromptCreationNode({
  item,
  selected,
  onChange,
  onExtraHeightChange,
  onConfigure,
}: NodeEditingProps & { item: CanvasCollectionItem }) {
  const label = CANVAS_KIND_LABELS[item.kind];
  const mode =
    TEXT_MODES.find(
      (entry) =>
        entry.instruction &&
        (item.prompt ?? "").startsWith(entry.instruction + "\n\n"),
    )?.value ?? "custom";
  const [modelOpen, setModelOpen] = useState(false);
  const [status, setStatus] = useState("");
  const textGeneration = useCanvasImageGeneration();
  const generation = textGeneration;
  const busy = generation.phase === "loading";
  useEffect(() => {
    if (!selected || busy) setModelOpen(false);
  }, [selected, busy]);
  useLayoutEffect(() => {
    if (selected) onExtraHeightChange(60);
  }, [selected, onExtraHeightChange]);
  return (
    <div
      className="canvas-media-card"
      data-kind={item.kind}
      data-pencil-node={resolvePromptPencilNode(item.kind)}
    >
      <CanvasCardHeader item={item} />
      {item.kind === "audio" ? (
        <AudioUploadBody item={item} onChange={onChange} />
      ) : (
        <div className="canvas-card-body" data-pencil-node="DwX1u">
          <textarea
            className="canvas-card-text"
            aria-label="画布文本"
            placeholder="在此直接编辑文本"
            readOnly={!selected || busy}
            maxLength={4000}
            value={
              busy && textGeneration.draftText
                ? textGeneration.draftText
                : (item.prompt ?? "")
            }
            onPointerDown={(event) => {
              if (selected) event.stopPropagation();
            }}
            onChange={(event) => onChange({ prompt: event.target.value })}
          />
        </div>
      )}
      {selected && (
        <CanvasComposerShell
          className="creation-composer prompt-composer"
          data-testid={`${item.kind}-composer`}
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
        >
          <textarea
            disabled={busy}
            title={busy ? "生成中暂不能编辑，取消或结束后可继续" : undefined}
            aria-label={`${label}提示词`}
            placeholder="描述你想要生成的内容"
            maxLength={item.kind === "text" ? 4000 : 7500}
            value={item.prompt ?? ""}
            onChange={(e) => onChange({ prompt: e.target.value })}
          />
          <div className="creation-controls">
            {item.kind === "text" && (
              <select
                aria-label="文案创作方式"
                className="canvas-writing-mode"
                data-pencil-node="i6LC2"
                value={mode}
                disabled={busy}
                onChange={(event) => {
                  const entry = TEXT_MODES.find(
                    (entry) => entry.value === event.target.value,
                  )!;
                  let content = item.prompt ?? "";
                  const previous = TEXT_MODES.find(
                    (mode) =>
                      mode.instruction &&
                      content.startsWith(mode.instruction + "\n\n"),
                  );
                  if (previous)
                    content = content.slice(previous.instruction.length + 2);
                  const prompt = entry.instruction
                    ? `${entry.instruction}\n\n${content}`
                    : content;
                  if (prompt.length > 4000) {
                    setStatus("加入指令后超过 4,000 字符，请先精简输入。");
                    return;
                  }
                  onChange({ prompt });
                  setStatus(
                    entry.instruction
                      ? "写作指令已加入输入，编辑后点击生成。"
                      : "已切换为自由写作，保留你的内容。",
                  );
                }}
              >
                {TEXT_MODES.map((entry) => (
                  <option key={entry.value} value={entry.value}>
                    {entry.label}
                  </option>
                ))}
              </select>
            )}
            {(item.kind === "text" || item.kind === "audio") && (
              <CreationModelPicker
                disabled={busy}
                kind={item.kind === "audio" ? "audio" : "text"}
                value={item.model ?? textGeneration.model}
                open={!busy && modelOpen}
                onToggle={() => setModelOpen(!modelOpen)}
                onChange={(model, selection) => {
                  onChange({
                    model,
                    providerConnectionId: selection?.connectionId,
                    generationSource:
                      selection?.source === "codex" ? "codex" : undefined,
                  });
                  setModelOpen(false);
                }}
                onConfigure={() => {
                  setModelOpen(false);
                  onConfigure();
                }}
              />
            )}
            {item.kind === "text" && (
              <ModelVariantControl
                disabled={busy}
                selection={{
                  source: item.generationSource === "codex" ? "codex" : "api",
                  model: item.model ?? textGeneration.model,
                  connectionId: item.providerConnectionId,
                }}
                onSelect={(selection) =>
                  onChange({
                    model: selection.model,
                    providerConnectionId: selection.connectionId,
                  })
                }
              />
            )}
            <GenerationAction
              generation={generation}
              label={label}
              onRun={() => {
                void textGeneration.run(
                  item.prompt ?? "",
                  1,
                  textGeneration.model,
                );
              }}
            />
          </div>
          <GenerationStatus generation={generation} />
          {status && (
            <p className="prompt-tool-status" role="status">
              {status}
            </p>
          )}
        </CanvasComposerShell>
      )}
    </div>
  );
}
