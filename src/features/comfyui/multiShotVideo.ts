import type {
  ComfyWorkflow,
  WorkflowRecord,
} from "../../domain/comfyWorkflow.ts";
import type { ComfyRuntimePort } from "./nativeRuntime.ts";
import { applySongSettings } from "./songWorkflow.ts";
import { gifSettings, type GifSettings } from "./gifSettings.ts";
export interface VideoShot {
  prompt: string;
  seconds: number;
}
const fps = 24;
const models = {
  unet: [
    "UNETLoader",
    "unet_name",
    "minimax_h3_fl2va_pruned_int8_convrot.safetensors",
  ],
  clip: [
    "CLIPLoader",
    "clip_name",
    "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors",
  ],
  vae: ["VAELoader", "vae_name", "minimax_h3_video_vae_fp16.safetensors"],
  audioVae: ["VAELoader", "vae_name", "minimax_h3_audio_vae_fp32.safetensors"],
} as const;
export function readVideoShots(graph: ComfyWorkflow): VideoShot[] | undefined {
  const count = graph.output?._meta?.kkShotCount;
  if (
    typeof count !== "number" ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 8
  )
    return;
  const shots = [];
  for (let n = 1; n <= count; n++) {
    const prompt = graph["guide" + n]?.inputs?.prompt,
      seconds = graph["audioTrim" + n]?.inputs?.duration;
    if (typeof prompt !== "string" || typeof seconds !== "number") return;
    shots.push({ prompt, seconds });
  }
  return shots;
}
export function buildMultiShot(
  shots: VideoShot[],
  previous?: ComfyWorkflow,
): ComfyWorkflow {
  if (
    !shots.length ||
    shots.length > 8 ||
    shots.some(
      (s) =>
        !s.prompt.trim() ||
        s.prompt.length > 4000 ||
        !Number.isInteger(s.seconds) ||
        s.seconds < 1 ||
        s.seconds > 10,
    )
  )
    throw Error("请输入 1 到 8 个镜头，每镜 1 到 10 秒，并填写提示词。");
  const node = (class_type: string, inputs: Record<string, unknown>) => ({
    class_type,
    inputs,
  });
  const graph: ComfyWorkflow = {
    unet:
      previous?.unet ??
      node("UNETLoader", {
        unet_name: models.unet[2],
        weight_dtype: "default",
      }),
    clip:
      previous?.clip ??
      node("CLIPLoader", {
        clip_name: models.clip[2],
        type: "minimax",
        device: "default",
      }),
    vae: previous?.vae ?? node("VAELoader", { vae_name: models.vae[2] }),
    audioVae:
      previous?.audioVae ?? node("VAELoader", { vae_name: models.audioVae[2] }),
    sampler:
      previous?.sampler ??
      node("KSamplerSelect", { sampler_name: "res_multistep" }),
    schedule:
      previous?.schedule ??
      node("BasicScheduler", {
        model: ["unet", 0],
        steps: 10,
        scheduler: "simple",
        denoise: 1,
      }),
  };
  let frames = "",
    audio = "";
  shots.forEach((shot, i) => {
    const n = i + 1,
      count = shot.seconds * fps;
    graph["guide" + n] = node("MiniMaxH3ImageToVideo", {
      clip: ["clip", 0],
      vae: ["vae", 0],
      prompt: shot.prompt,
      width: 320,
      height: 320,
      length: Math.ceil((count - 1) / 8) * 8 + 1,
    });
    graph["condition" + n] = node("BasicGuider", {
      model: ["unet", 0],
      conditioning: ["guide" + n, 0],
    });
    graph["seed" + n] = node("RandomNoise", { noise_seed: 8519 + n });
    graph["sample" + n] = node("SamplerCustomAdvanced", {
      noise: ["seed" + n, 0],
      guider: ["condition" + n, 0],
      sampler: ["sampler", 0],
      sigmas: ["schedule", 0],
      latent_image: ["guide" + n, 1],
    });
    graph["image" + n] = node("VAEDecode", {
      samples: ["sample" + n, 0],
      vae: ["vae", 0],
    });
    graph["audio" + n] = node("VAEDecodeAudio", {
      samples: ["sample" + n, 0],
      vae: ["audioVae", 0],
    });
    graph["trim" + n] = node("ImageFromBatch", {
      image: ["image" + n, 0],
      batch_index: 0,
      length: count,
    });
    graph["audioTrim" + n] = node("TrimAudioDuration", {
      audio: ["audio" + n, 0],
      start_index: 0,
      duration: shot.seconds,
    });
    if (i) {
      graph["frames" + n] = node("ImageBatch", {
        image1: [frames, 0],
        image2: ["trim" + n, 0],
      });
      graph["sound" + n] = node("AudioConcat", {
        audio1: [audio, 0],
        audio2: ["audioTrim" + n, 0],
        direction: "after",
      });
    }
    frames = i ? "frames" + n : "trim1";
    audio = i ? "sound" + n : "audioTrim1";
  });
  graph.video = node("CreateVideo", {
    images: [frames, 0],
    audio: [audio, 0],
    fps,
    bit_depth: 8,
  });
  graph.output = {
    ...node("SaveVideo", {
      video: ["video", 0],
      filename_prefix: "KK-multishot",
      format: "mp4",
      codec: "h264",
    }),
    _meta: { kkShotCount: shots.length },
  };
  return graph;
}
export function buildGifWorkflow(
  prompt: string,
  options: GifSettings,
  previous?: ComfyWorkflow,
): ComfyWorkflow {
  const settings = gifSettings.parse(options);
  const graph = buildMultiShot([{ prompt, seconds: 1 }], previous);
  const [w, h] = settings.size.split("x").map(Number);
  graph.guide1.inputs = {
    ...graph.guide1.inputs,
    width: Math.round((320 * w) / Math.max(w, h) / 16) * 16,
    height: Math.round((320 * h) / Math.max(w, h) / 16) * 16,
  };
  delete graph.audioVae;
  delete graph.audio1;
  delete graph.audioTrim1;
  delete graph.video.inputs!.audio;
  graph.output._meta = { kkGif: settings };
  graph.output.inputs!.filename_prefix = "KK-loop";
  return graph;
}
export async function createMultiShotWorkflow(
  runtime: ComfyRuntimePort,
  kind: "shots" | "gif" | "song" = "shots",
) {
  const gif = kind === "gif";
  const song = kind === "song";
  let graph = gif
    ? buildGifWorkflow("蓝色纸风车在窗边缓慢旋转。", {
        size: "288x288",
        frames: 10,
        delayMs: 200,
      })
    : buildMultiShot([
        { prompt: "A red paper boat on calm water, wide shot.", seconds: 2 },
        {
          prompt: "Close-up of a blue origami bird in a bright room.",
          seconds: 2,
        },
      ]);
  if (song) {
    graph = buildMultiShot([{ prompt: "Instrumental music", seconds: 1 }]);
    for (const key of ["image1", "trim1", "video"]) delete graph[key];
    graph.guide1.inputs = { ...graph.guide1.inputs, width: 256, height: 160 };
    graph.seed1.inputs = { noise_seed: 4911 };
    graph.schedule.inputs = { ...graph.schedule.inputs, steps: 8 };
    graph.output = {
      class_type: "SaveAudioMP3",
      inputs: {
        audio: ["audioTrim1", 0],
        filename_prefix: "KK-song",
        quality: "320k",
      },
    };
    graph = applySongSettings(graph, {
      caption: "轻柔的钢琴伴奏，清晰的人声。",
      lyrics: "",
      duration: 7,
    });
  }
  const definitions = new Map<string, unknown>();
  for (const [key, [type, field, fallback]] of Object.entries(models)) {
    if (!graph[key]) continue;
    if (!definitions.has(type))
      definitions.set(type, await runtime.json("/object_info/" + type));
    const info = definitions.get(type) as Record<
      string,
      { input?: { required?: Record<string, unknown[]> } }
    >;
    const spec = info?.[type]?.input?.required?.[field];
    const options = Array.isArray(spec?.[0])
      ? spec[0]
      : (spec?.[1] as { options?: unknown[] })?.options;
    const found = options?.find(
      (s: unknown) =>
        typeof s === "string" &&
        (s === fallback || s.split(/[\\/]/).at(-1) === fallback),
    );
    if (!found) throw Error("当前服务缺少本地工作流模型：" + fallback);
    graph[key].inputs![field] = found;
  }
  const now = Date.now();
  const record: WorkflowRecord = {
    id: kind + "-" + crypto.randomUUID(),
    name: song ? "本地歌曲" : gif ? "循环动图" : "多镜头视频",
    description: song
      ? "按音乐描述、歌词与时长生成音频。"
      : gif
        ? "按指定画幅、帧数和每帧时长生成循环 GIF。"
        : "按镜头排序生成，并保留每镜画面与音轨。",
    source: "starter",
    tags: song ? ["歌曲"] : gif ? ["动图"] : ["视频", "多镜头"],
    workflow: graph,
    createdAt: now,
    updatedAt: now,
  };
  return { record, checkpoints: [] as string[] };
}
