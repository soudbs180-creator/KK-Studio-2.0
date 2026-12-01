import type { CanvasParameters } from "../../domain/canvasItems";

export function defaultCanvasParameters(
  video: boolean,
  desktopImage: boolean,
): CanvasParameters {
  return {
    ratio: video ? "16:9" : "1:1",
    quality: video ? "720p" : "1K",
    duration: video ? "4" : "7",
    count: video || desktopImage ? "1" : "8",
    soundEnabled: false,
  };
}

export function resolveMaxGenerationCount(usesCodex: boolean, max = 8) {
  return usesCodex ? 4 : Math.min(8, max);
}
