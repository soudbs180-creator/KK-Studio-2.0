import {
  MAX_DOCUMENT_BYTES,
  XLSX_MIME,
  XLSX_BYTE_LIMIT,
} from "../../packages/creation-contracts/documentAssets.ts";

const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

/** Bound the uncompressed workbook before passing its bytes to the spreadsheet reader. */
function isWorkbook(bytes: Uint8Array) {
  if (bytes.length < 22 || bytes.length > XLSX_BYTE_LIMIT) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const word = (at: number) => view.getUint16(at, true);
  const dword = (at: number) => view.getUint32(at, true);
  let end = bytes.length - 22;
  const limit = Math.max(0, end - 65535);
  while (
    end >= limit &&
    (dword(end) !== 0x06054b50 || end + 22 + word(end + 20) !== bytes.length)
  )
    end--;
  if (end < limit || dword(0) !== 0x04034b50 || dword(end + 4) !== 0)
    return false;
  const count = word(end + 10),
    start = dword(end + 16);
  if (count > 4096 || start + dword(end + 12) !== end) return false;
  let offset = start,
    expanded = 0;
  const names = new Set<string>();
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || dword(offset) !== 0x02014b50) return false;
    expanded += dword(offset + 24);
    const nameLength = word(offset + 28);
    const next =
      offset + 46 + nameLength + word(offset + 30) + word(offset + 32);
    if (next > end || expanded > 32 * 1024 * 1024 || word(offset + 8) & 1)
      return false;
    names.add(
      new TextDecoder().decode(
        bytes.subarray(offset + 46, offset + 46 + nameLength),
      ),
    );
    offset = next;
  }
  return (
    offset === end &&
    names.has("[Content_Types].xml") &&
    names.has("xl/workbook.xml")
  );
}

export function isDocumentOriginal(mime: string, bytes: Uint8Array): boolean {
  if (!bytes.length || bytes.length > MAX_DOCUMENT_BYTES) return false;
  if (mime === XLSX_MIME) return isWorkbook(bytes);
  const pdf = PDF_SIGNATURE.every((byte, index) => bytes[index] === byte);
  if (mime === "application/pdf") return pdf;
  if (mime !== "text/plain" || pdf || bytes.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}
