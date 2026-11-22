import { assertImageDimensions } from "./mask.ts";
import { cropImage, decodeImage } from "./imageProcessing.ts";
import type { EditCrop } from "./regions.ts";

export type OpenGridRaster = (
  source: string,
  signal?: AbortSignal,
) => Promise<{
  width: number;
  height: number;
  slice(crop: EditCrop): Promise<string>;
  close(): void;
}>;

export const openGridRaster: OpenGridRaster = async (source, signal) => {
  if (
    typeof OffscreenCanvas !== "function" ||
    typeof createImageBitmap !== "function"
  ) {
    const image = await decodeImage(source, signal);
    return {
      width: image.width,
      height: image.height,
      async slice(crop) {
        return cropImage(
          image,
          crop,
          Math.max(crop.width, crop.height),
        ).toDataURL("image/png");
      },
      close() {},
    };
  }
  const blob = await (await fetch(source, { signal })).blob();
  const image = await createImageBitmap(blob);
  try {
    assertImageDimensions(image.width, image.height);
  } catch (error) {
    image.close();
    throw error;
  }
  return {
    width: image.width,
    height: image.height,
    async slice({ x, y, width, height }) {
      signal?.throwIfAborted();
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("当前环境无法读取图片像素。");
      context.drawImage(image, x, y, width, height, 0, 0, width, height);
      const png = await canvas.convertToBlob({ type: "image/png" });
      const bytes = new Uint8Array(await png.arrayBuffer());
      const chunks: string[] = [];
      for (let offset = 0; offset < bytes.length; offset += 0x8000)
        chunks.push(
          String.fromCharCode(...bytes.subarray(offset, offset + 0x8000)),
        );
      return "data:image/png;base64," + btoa(chunks.join(""));
    },
    close: () => image.close(),
  };
};
