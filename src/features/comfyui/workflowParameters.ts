import { applySongSettings, readSong } from "./songWorkflow.ts";
import type { ComfyWorkflow } from "../../domain/comfyWorkflow.ts";

export interface WorkflowParameter {
  nodeId: string;
  input: string;
  label: string;
  value: string | number;
  min?: number;
  max?: number;
  multiline?: boolean;
  step?: number;
}
type Field = Omit<WorkflowParameter, "nodeId" | "input" | "value">;
const fields: Record<string, Field> = {
  seed: { label: "Seed", min: 0, max: Number.MAX_SAFE_INTEGER },
  noise_seed: { label: "Seed", min: 0, max: Number.MAX_SAFE_INTEGER },
  steps: { label: "步数", min: 1, max: 10000 },
  width: { label: "宽度", min: 1, max: 32768 },
  height: { label: "高度", min: 1, max: 32768 },
  sampler_name: { label: "采样器" },
  ckpt_name: { label: "Checkpoint 模型" },
};
const lyrics: Field = { label: "歌词", multiline: true };
const caption: Field = { label: "音乐描述", multiline: true };
const seconds = (min: number, max: number, step: number): Field => ({
  label: "时长（秒）",
  min,
  max,
  step,
});
const music3Duration = seconds(0.04, 360, 0.04);
const videoFields = {
  prompt: { label: "提示词", multiline: true },
  length: { label: "生成帧数", min: 5, max: 3600 },
};
const animationFps = {
  label: "帧率（帧/秒）",
  min: 0.01,
  max: 1000,
  step: 0.01,
};
const nodeFields = new Map<string, Record<string, Field>>([
  [
    "MiniMaxMusic3TextEncode",
    {
      caption,
      lyrics,
      max_duration: { ...music3Duration, label: "最长时长（秒）" },
    },
  ],
  ["EmptyMiniMaxMusic3LatentAudio", { seconds: music3Duration }],
  ["TextEncodeAceStepAudio", { tags: caption, lyrics }],
  [
    "TextEncodeAceStepAudio15",
    {
      tags: caption,
      lyrics,
      bpm: { label: "速度（BPM）", min: 10, max: 300 },
      duration: seconds(0, 2000, 0.1),
    },
  ],
  ["EmptyAceStepLatentAudio", { seconds: seconds(1, 1000, 0.1) }],
  ["EmptyAceStep15LatentAudio", { seconds: seconds(1, 1000, 0.01) }],
  ["EmptyLatentAudio", { seconds: seconds(1, 1000, 0.1) }],
  [
    "TrimAudioDuration",
    { duration: seconds(0.01, Number.MAX_SAFE_INTEGER, 0.01) },
  ],
  ["MiniMaxH3ImageToVideo", videoFields],
  ["MiniMaxH3ReferenceToVideo", videoFields],
  ["EmptyMiniMaxH3LatentAV", { length: videoFields.length }],
  ["ImageFromBatch", { length: { label: "输出帧数", min: 1, max: 4096 } }],
  ["CreateVideo", { fps: { label: animationFps.label, min: 1, max: 120 } }],
  ["SaveWEBM", { fps: animationFps }],
  ["SaveAnimatedPNG", { fps: animationFps }],
  ["SaveAnimatedWEBP", { fps: animationFps }],
]);

function linkedId(value: unknown): string | undefined {
  return Array.isArray(value) &&
    value.length === 2 &&
    (typeof value[0] === "string" || typeof value[0] === "number") &&
    Number.isInteger(value[1])
    ? String(value[0])
    : undefined;
}
export function workflowParameters(
  workflow: ComfyWorkflow,
): WorkflowParameter[] {
  const song = readSong(workflow);
  if (song)
    return [
      { nodeId: "output", input: "caption", value: song.caption, ...caption },
      { nodeId: "output", input: "lyrics", value: song.lyrics, ...lyrics },
      {
        nodeId: "output",
        input: "duration",
        value: song.duration,
        ...seconds(1, 10, 0.01),
      },
    ];
  const roles = new Map<string, Set<string>>();
  function mark(value: unknown, role: string, seen = new Set<string>()) {
    const id = linkedId(value);
    if (!id || seen.has(id) || !workflow[id]) return;
    seen.add(id);
    const current = roles.get(id) ?? new Set<string>();
    current.add(role);
    roles.set(id, current);
    for (const input of Object.values(workflow[id].inputs ?? {}))
      mark(input, role, seen);
  }
  for (const node of Object.values(workflow)) {
    mark(node.inputs?.positive, "正向提示词");
    mark(node.inputs?.negative, "反向提示词");
  }
  return Object.entries(workflow).flatMap(([nodeId, node]) =>
    Object.entries(node.inputs ?? {}).flatMap(([input, value]) => {
      if (typeof value !== "string" && typeof value !== "number") return [];
      const prompt =
        ["text", "text_g", "text_l"].includes(input) &&
        /CLIPTextEncode/.test(node.class_type);
      const field = prompt
        ? {
            label: [...(roles.get(nodeId) ?? ["提示词"])].join(" / "),
            multiline: true,
          }
        : Object.hasOwn(nodeFields.get(node.class_type) ?? {}, input)
          ? nodeFields.get(node.class_type)![input]
          : Object.hasOwn(fields, input)
            ? fields[input]
            : undefined;
      return field ? [{ nodeId, input, value, ...field }] : [];
    }),
  );
}
export function updateWorkflowParameter(
  workflow: ComfyWorkflow,
  nodeId: string,
  input: string,
  value: string | number,
): ComfyWorkflow {
  const parameter = workflowParameters(workflow).find(
    (p) => p.nodeId === nodeId && p.input === input,
  );
  if (
    !parameter ||
    typeof value !== typeof parameter.value ||
    (typeof value === "number" &&
      (!Number.isFinite(value) ||
        (parameter.step === undefined
          ? !Number.isSafeInteger(value)
          : Math.abs(
              (value - (parameter.min ?? 0)) / parameter.step -
                Math.round((value - (parameter.min ?? 0)) / parameter.step),
            ) > 1e-6) ||
        value < (parameter.min ?? 0) ||
        value > (parameter.max ?? Number.MAX_SAFE_INTEGER)))
  )
    throw new Error("参数无效，请按字段的范围和步长输入。");
  const song = readSong(workflow);
  if (song && nodeId === "output")
    return applySongSettings(workflow, { ...song, [input]: value });
  const node = workflow[nodeId];
  return {
    ...workflow,
    [nodeId]: { ...node, inputs: { ...node.inputs, [input]: value } },
  };
}
