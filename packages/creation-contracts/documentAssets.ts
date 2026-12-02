export const CANVAS_DOCUMENT_ACCEPT = ".pdf,.txt,.md,.csv,.xlsx";
export const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const XLSX_BYTE_LIMIT = 4 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 32 * 1024 * 1024;

export function isCanvasDocumentMime(mime: string): boolean {
  return (
    mime === XLSX_MIME || mime === "application/pdf" || mime === "text/plain"
  );
}

export function isLocalDocumentMetadata(value: {
  mime: string;
  source?: string;
  isAiGenerated?: boolean;
  size?: number;
}): boolean {
  return (
    isCanvasDocumentMime(value.mime) &&
    value.source === "upload" &&
    value.isAiGenerated === false &&
    (value.size === undefined || value.size <= MAX_DOCUMENT_BYTES)
  );
}
