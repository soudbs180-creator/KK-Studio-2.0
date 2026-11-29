import { bindDesignComposition } from "../../domain/designComposition.ts";
import { renderLayeredArtboard } from "./renderLayeredArtboard.ts";

/** Render a bound, project-local design with the same renderer as the layer editor. */
export async function renderDesignComposition(
  template: unknown,
  run: unknown,
  availableAssets: ReadonlySet<string>,
) {
  const composition = bindDesignComposition(template, run);
  if (composition.sourceAssets.some((id) => !availableAssets.has(id)))
    throw new Error("设计模板引用了当前画布之外的素材。");
  if (Math.max(composition.artboard.width, composition.artboard.height) > 4096)
    throw new Error("设计合成尺寸不能超过 4096。");
  await document.fonts.ready;
  const canvas = await renderLayeredArtboard(composition.artboard, {
    textLayout: composition.textLayout,
  });
  const png = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (image) =>
        image ? resolve(image) : reject(new Error("设计 PNG 编码失败。")),
      "image/png",
    ),
  );
  return { composition, png, width: canvas.width, height: canvas.height };
}
