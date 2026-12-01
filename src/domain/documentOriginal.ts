import { MAX_DOCUMENT_BYTES } from "../../packages/creation-contracts/documentAssets.ts";

const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

export function isDocumentOriginal(mime: string, bytes: Uint8Array): boolean {
  if (!bytes.length || bytes.length > MAX_DOCUMENT_BYTES) return false;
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
