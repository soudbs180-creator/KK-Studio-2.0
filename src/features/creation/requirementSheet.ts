import type { CreateProjectInput, CreationAttachment } from "./model.ts";
import { loadCanvasFile, storeCanvasFile } from "./assetRepository.ts";

const SHEET_MIME = "text/csv";
const PROMPT_LIMIT = 4000;
const SHEET_BYTE_LIMIT = PROMPT_LIMIT * 4;

export const isRequirementSheet = (item: CreationAttachment) =>
  item.mime === SHEET_MIME && /\.csv$/i.test(item.name);

export async function archiveRequirementSheet(
  file: File,
): Promise<CreationAttachment> {
  if (!file.size || file.size > SHEET_BYTE_LIMIT)
    throw new Error("需求表为空或超出首页输入上限，请选择本张图所需的行。");
  const assetId = await storeCanvasFile(file);
  return {
    id: "attachment-" + crypto.randomUUID(),
    assetId,
    name: file.name,
    mime: SHEET_MIME,
    size: file.size,
  };
}

/** Read only selected local originals. Provider attachment slots remain image-only. */
export async function prepareRequirementInput<T extends CreateProjectInput>(
  input: T,
  read = loadCanvasFile,
): Promise<T> {
  const sheets = input.attachments.filter(isRequirementSheet);
  if (!sheets.length) return input;
  const sections = [input.prompt.trim() || "按需求表制作一张功能主图。"];
  const sources = [];
  const { parseCsv } = await import("ooxml-core/xlsx/load");
  for (const sheet of sheets) {
    if (!sheet.assetId) throw new Error("需求表缺少原件，请重新添加。");
    const original = await read(sheet.assetId);
    if (original.type !== "text/plain" || original.size > SHEET_BYTE_LIMIT)
      throw new Error("需求表原件格式或大小不符，请重新添加。");
    const rows = parseCsv(await original.text()).filter((row) =>
      row.some((cell) => cell.trim()),
    );
    if (!rows.length) throw new Error("需求表没有可读取的内容。");
    sections.push(
      "需求表 " +
        JSON.stringify(sheet.name) +
        "\n" +
        rows.map((row) => JSON.stringify(row)).join("\n"),
    );
    sources.push({ name: sheet.name, assetId: sheet.assetId });
  }
  const prompt = sections.join("\n\n");
  if (prompt.length > PROMPT_LIMIT)
    throw new Error(
      "提示词与需求表合计超过 4,000 字，请缩小本次需求范围。草稿已保留。",
    );
  return {
    ...input,
    prompt,
    attachments: input.attachments.filter((item) => !isRequirementSheet(item)),
    requirementSheets: sources,
  };
}
