import type { CreateProjectInput, CreationAttachment } from "./model.ts";
import { loadCanvasFile, storeCanvasFile } from "./assetRepository.ts";
import {
  parseCommercialRequirementRows,
  type CommercialRequirementPlan,
} from "../../domain/commercialRequirementParser.ts";

const SHEET_MIME = "text/csv";
const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const PROMPT_LIMIT = 4000;
const SHEET_BYTE_LIMIT = PROMPT_LIMIT * 4;
const XLSX_BYTE_LIMIT = 4 * 1024 * 1024;

export const isRequirementSheetName = (name: string) =>
  /\.(csv|xlsx)$/i.test(name);

export const isRequirementSheet = (item: CreationAttachment) =>
  (item.mime === SHEET_MIME ||
    item.mime === XLSX_MIME ||
    isRequirementSheetName(item.name)) &&
  isRequirementSheetName(item.name);

async function workbookBytesToRows(
  bytes: Uint8Array,
  fileName: string,
): Promise<{ rows: string[][]; csvText: string }> {
  const { loadWorkbook, parseCsv, sheetToCsv } =
    await import("ooxml-core/xlsx/load");
  const workbook = await loadWorkbook(bytes, { fileName, formulas: false });
  const parts: string[] = [];
  for (let i = 0; i < workbook.sheets.length; i += 1) {
    const csv = sheetToCsv(workbook, i, { escapeFormulas: false }).trim();
    if (csv) parts.push(csv);
  }
  const csvText = parts.join("\n");
  const rows = parseCsv(csvText).filter((row) =>
    row.some((cell) => cell.trim()),
  );
  if (!rows.length) throw new Error("需求表没有可读取的内容。");
  return { rows, csvText };
}

export async function archiveRequirementSheet(
  file: File,
): Promise<CreationAttachment> {
  const isXlsx = /\.xlsx$/i.test(file.name) || file.type === XLSX_MIME;
  const maxBytes = isXlsx ? XLSX_BYTE_LIMIT : SHEET_BYTE_LIMIT;
  if (!file.size || file.size > maxBytes)
    throw new Error("需求表为空或超出首页输入上限，请选择本张图所需的行。");

  let fileToStore = file;
  if (isXlsx) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { csvText } = await workbookBytesToRows(bytes, file.name);
    if (csvText.length > SHEET_BYTE_LIMIT) {
      throw new Error("需求表转换后超出首页输入上限，请缩小工作表范围。");
    }
    const normalizedName = file.name.replace(/\.xlsx$/i, ".xlsx.csv");
    fileToStore = new File([csvText], normalizedName, { type: SHEET_MIME });
  }

  const assetId = await storeCanvasFile(fileToStore);
  return {
    id: "attachment-" + crypto.randomUUID(),
    assetId,
    name: file.name,
    mime: isXlsx ? XLSX_MIME : SHEET_MIME,
    size: file.size,
  };
}

async function readSheetRows(
  sheet: CreationAttachment,
  original: Blob,
): Promise<string[][]> {
  const bytes = new Uint8Array(await original.arrayBuffer());
  const isZipXlsx =
    original.type === XLSX_MIME ||
    (bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b);
  if (isZipXlsx) {
    if (bytes.length > XLSX_BYTE_LIMIT) {
      throw new Error("需求表原件大小超出限制，请重新添加。");
    }
    return (await workbookBytesToRows(bytes, sheet.name)).rows;
  }
  if (original.type !== "text/plain" || original.size > SHEET_BYTE_LIMIT)
    throw new Error("需求表原件格式或大小不符，请重新添加。");
  const { parseCsv } = await import("ooxml-core/xlsx/load");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const rows = parseCsv(text).filter((row) => row.some((cell) => cell.trim()));
  if (!rows.length) throw new Error("需求表没有可读取的内容。");
  return rows;
}

export async function parseRequirementSheetStructured(
  sheet: CreationAttachment,
  read = loadCanvasFile,
): Promise<CommercialRequirementPlan> {
  if (!sheet.assetId) throw new Error("需求表缺少原件，请重新添加。");
  const original = await read(sheet.assetId);
  const rows = await readSheetRows(sheet, original);
  return parseCommercialRequirementRows(rows, sheet.name);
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
  for (const sheet of sheets) {
    if (!sheet.assetId) throw new Error("需求表缺少原件，请重新添加。");
    const original = await read(sheet.assetId);
    const rows = await readSheetRows(sheet, original);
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
