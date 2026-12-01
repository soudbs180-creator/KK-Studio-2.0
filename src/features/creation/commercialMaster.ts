import type {
  CommercialGuide,
  CreateProjectInput,
  CreationAttachment,
} from "../../../packages/creation-contracts/creation.ts";
import type { CanvasCollectionItem } from "../../domain/canvasItems.ts";
import type { ProviderConnection } from "../../domain/providerConnections.ts";
import { enabledModelsForConnection } from "../models/index.ts";
import { loadStoredAsset } from "./assetRepository.ts";

export function masterGuideFromNode(
  node: CanvasCollectionItem | undefined,
): CommercialGuide | undefined {
  if (
    !node?.commercialSlices ||
    !node.assetId ||
    !node.mediaWidth ||
    !node.mediaHeight
  )
    return;
  return {
    title: node.title,
    assetId: node.assetId,
    width: node.mediaWidth,
    height: node.mediaHeight,
    slices: node.commercialSlices,
    productAssetIds: node.commercialProductAssetIds,
    prompt: node.prompt ?? node.description,
  };
}

async function archivedReference(
  assetId: string,
  name: string,
  role: CreationAttachment["role"],
): Promise<CreationAttachment> {
  const asset = await loadStoredAsset(assetId);
  if (!asset || !/^image\/(png|jpeg|webp|gif)$/.test(asset.mime))
    throw Error("母图的参考原件缺失，请重新添加。");
  const encoded = asset.preview.split(",")[1] ?? "";
  const size =
    Math.floor((encoded.length * 3) / 4) -
    (encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0);
  return { id: assetId, assetId, name, mime: asset.mime, size, role };
}

export async function commercialProductReferences(guide: CommercialGuide) {
  if (!guide.productAssetIds?.length)
    throw Error("请重新从需求表与产品原件准备母图构图。");
  return Promise.all(
    guide.productAssetIds.map((id) =>
      archivedReference(id, "产品参考图", "主体"),
    ),
  );
}

export function matchingMasterSize(
  guide: CommercialGuide,
  sizes: readonly string[] = [],
  preferred?: string,
) {
  const exact = guide.width + "x" + guide.height;
  const compatible = sizes.filter((size) => {
    const [w, h] = size.split("x").map(Number);
    return (
      w > 0 && h > 0 && Math.abs(h - (guide.height * w) / guide.width) <= 1
    );
  });
  if (sizes.length && !compatible.length)
    throw Error(
      "当前模型公布的尺寸均与母图比例不符，请调整需求表或选择其他模型。",
    );
  return compatible.includes(exact)
    ? exact
    : preferred && compatible.includes(preferred)
      ? preferred
      : compatible[0];
}

export async function prepareCommercialMasterInput(
  input: CreateProjectInput,
  connection: ProviderConnection,
): Promise<CreateProjectInput> {
  const masters = input.commercialGuides?.filter((g) => g.slices?.length);
  if (!masters?.length) return input;
  if (masters.length !== 1 || input.kind !== "image")
    throw Error("每次母图生成请选择一份连续 A+ 需求表与图片模型。");
  const guide = masters[0];
  const sizes = enabledModelsForConnection(connection).find(
    (m) => m.id === input.model,
  )?.sizes;
  const imageSize = matchingMasterSize(guide, sizes, input.imageSize);
  const attachments = [...input.attachments];
  if (!attachments.length) throw Error("生成母图需要产品参考原件。");
  if (
    attachments.length < (connection.capabilities.maxReferences ?? 0) &&
    !attachments.some((a) => a.assetId === guide.assetId)
  )
    attachments.push(
      await archivedReference(guide.assetId, "母图构图示意.png", "构图"),
    );
  const instruction =
    "本次只生成一张连续 A+ 成品母图，整图尺寸 " +
    guide.width +
    "×" +
    guide.height +
    "。产品以主体原件为准，构图示意仅用于布局。按以下坐标自上而下排布，画面连续。";
  const regions = guide.slices!.map(
    (s) => s.title + " y=" + s.y + " " + s.width + "×" + s.height,
  );
  const prompt = [instruction, ...regions, input.prompt].join("\n");
  return { ...input, imageSize, attachments, prompt };
}
