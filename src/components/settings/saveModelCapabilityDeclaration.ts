import { voiceCatalogSchema } from "../../domain/audioVoiceCatalog.ts";
import type { ProviderConnection } from "../../domain/providerConnections";
import {
  modelProviderSchema,
  type ModelProviderProfile,
} from "../../domain/modelProvider";
import {
  catalogForConnection,
  saveModelCatalog,
} from "../../features/models/index.ts";
import { imageDeclarationFromDraft } from "./ImageModelCapabilityFields";
import type useModelCapabilityDraft from "./useModelCapabilityDraft";

export function saveModelCapabilityDeclaration(
  profile: ModelProviderProfile,
  connection: ProviderConnection,
  {
    kind,
    sizes,
    family,
    variant,
    aliases,
    image,
    voices,
  }: ReturnType<typeof useModelCapabilityDraft>["value"],
): void {
  const valid = modelProviderSchema.safeParse(profile);
  if (!valid.success)
    throw new Error(valid.error.issues[0]?.message ?? "请检查供应商配置。");
  const values = sizes.split(/[,，\s]+/).filter(Boolean);
  if (values.some((v) => !/^([1-9]\d{1,4})x([1-9]\d{1,4})$/.test(v)))
    throw new Error("尺寸请填写宽x高，例如 1024x1024。");
  const declaration =
    kind === "image" ? imageDeclarationFromDraft(image) : undefined;
  const voiceText = voices?.trim();
  let voiceCatalog;
  if (kind === "audio" && voiceText) {
    try {
      voiceCatalog = voiceCatalogSchema.parse(JSON.parse(voiceText));
    } catch {
      throw new Error("请检查音色 ID、名称、语言列表及公开样音地址。");
    }
  }
  const model = {
    id: valid.data.model,
    family: family.trim() || undefined,
    variant: variant.trim() || undefined,
    aliases: aliases
      .split(/[,，]/)
      .map((v) => v.trim())
      .filter(Boolean),
    kind,
    sizes: kind === "image" ? [...new Set(values)] : undefined,
    image: declaration,
    voices: voiceCatalog,
    source: "manual" as const,
  };
  const rawModels = catalogForConnection({ ...connection, model: model.id });
  saveModelCatalog(
    connection,
    [...rawModels.filter((item) => item.id !== model.id), model],
    true,
  );
}
