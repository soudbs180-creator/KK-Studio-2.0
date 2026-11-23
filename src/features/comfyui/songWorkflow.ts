import { z } from "zod";
import type { ComfyWorkflow } from "../../domain/comfyWorkflow.ts";

export const songSettings = z.strictObject({
  caption: z.string().max(1600),
  lyrics: z.string().max(2000),
  duration: z.number().min(1).max(10).multipleOf(0.01),
});
export type SongSettings = z.infer<typeof songSettings>;

export function readSong(graph: ComfyWorkflow): SongSettings | undefined {
  if (
    graph.guide1?.class_type !== "MiniMaxH3ImageToVideo" ||
    graph.audioTrim1?.class_type !== "TrimAudioDuration" ||
    graph.output?.class_type !== "SaveAudioMP3"
  )
    return;
  const parsed = songSettings.safeParse(graph.output._meta?.kkSong);
  return parsed.success ? parsed.data : undefined;
}
export function applySongSettings(
  graph: ComfyWorkflow,
  input: SongSettings,
): ComfyWorkflow {
  const settings = songSettings.parse(input);
  const prompt = settings.lyrics.trim()
    ? settings.caption.trim() +
      " The exact lyrics to sing are:\n" +
      settings.lyrics
    : "Instrumental music without vocals. " + settings.caption.trim();
  return {
    ...graph,
    guide1: {
      ...graph.guide1,
      inputs: {
        ...graph.guide1.inputs,
        prompt,
        length: Math.ceil(settings.duration * 24) + 7,
      },
    },
    audioTrim1: {
      ...graph.audioTrim1,
      inputs: { ...graph.audioTrim1.inputs, duration: settings.duration },
    },
    output: {
      ...graph.output,
      _meta: { ...graph.output._meta, kkSong: settings },
    },
  };
}
