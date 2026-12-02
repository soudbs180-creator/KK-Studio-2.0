import { invoke, isTauri } from "@tauri-apps/api/core";
import type { BoundComposition } from "../domain/designComposition.ts";
import { loadStoredAsset } from "../features/creation/index.ts";

function readPngDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

function recognize(preview: string) {
  const [header, data] = preview.split(",", 2);
  if (header !== "data:image/png;base64" || !data)
    throw new Error("设计 OCR 需要 PNG 图片。");
  return invoke<string>("recognize_design_png", { dataBase64: data });
}

const normalize = (value: string) =>
  value.normalize("NFKC").replace(/\s+/g, "");

export function defaultsToDesignOcr() {
  return isTauri() && /Windows NT/.test(navigator.userAgent);
}

export async function verifyDesignOcr(
  composition: BoundComposition,
  output: Blob,
  ensureCurrent: () => void,
) {
  if (!isTauri()) throw new Error("请在 Windows 桌面运行带 OCR 的设计合成。");
  const text = composition.artboard.layers.filter(
    (layer) =>
      layer.kind === "EditableText" && layer.visible && layer.opacity > 0,
  );
  if (text.length !== 1 || text[0].kind !== "EditableText")
    throw new Error("当前 OCR 合成须使用一个可见文案图层。");
  for (const assetId of composition.sourceAssets) {
    ensureCurrent();
    const asset = await loadStoredAsset(assetId);
    if (asset?.mime !== "image/png")
      throw new Error("设计 OCR 底图须已归档为 PNG。");
    if (normalize(await recognize(asset.preview)))
      throw new Error("底图 OCR 检测到文字，合成已停止。");
  }
  ensureCurrent();
  const recognized = normalize(await recognize(await readPngDataUrl(output)));
  if (!recognized || recognized !== normalize(text[0].text))
    throw new Error("成品 OCR 与文案不一致，未写入画布。");
  return { checkedSourceAssets: composition.sourceAssets.length, recognized };
}
