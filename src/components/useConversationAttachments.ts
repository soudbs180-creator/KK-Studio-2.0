import { useEffect, useRef, useState } from "react";
import type { CreationAttachment } from "../features/creation/index.ts";
import {
  isRequirementSheetName,
  storeGeneratedAsset,
} from "../features/creation/index.ts";
import { readAttachmentBatch } from "./readAttachmentBatch";

export const ACCEPTED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
];

export default function useConversationAttachments({
  draftKey,
  attachments,
  onChange,
  onStatus,
  maxAttachments = 4,
  strictBatch = false,
  allowRequirementSheets = false,
  onImportState,
}: {
  /** Prevent a FileReader callback from committing into a different project. */
  draftKey?: string;
  attachments: CreationAttachment[];
  onChange: (attachments: CreationAttachment[]) => void;
  onStatus: (status: string) => void;
  maxAttachments?: number;
  strictBatch?: boolean;
  allowRequirementSheets?: boolean;
  onImportState?: (error: string | null) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const attachmentRef = useRef(attachments);
  const callbacks = useRef({
    onChange,
    onStatus,
    onImportState,
    maxAttachments,
  });
  const draftKeyRef = useRef(draftKey);
  const readersRef = useRef<Set<FileReader>>(new Set());
  const liveRef = useRef(true);
  const readGeneration = useRef(0);
  const pendingRef = useRef(0);
  const [readingFiles, setReadingFiles] = useState(0);
  attachmentRef.current = attachments;
  callbacks.current = { onChange, onStatus, onImportState, maxAttachments };
  // Update during render as well as in the effect: a FileReader event can be
  // delivered between the new render and the effect flush.
  draftKeyRef.current = draftKey;
  useEffect(() => {
    readGeneration.current += 1;
    draftKeyRef.current = draftKey;
    attachmentRef.current = attachments;
    // A project switch invalidates all callbacks still reading files for the
    // previous project. FileReader.abort() is safe after load/error too.
    readersRef.current.forEach((reader) => reader.abort());
    readersRef.current.clear();
    pendingRef.current = 0;
    setReadingFiles(0);
  }, [draftKey]);
  useEffect(() => {
    liveRef.current = true;
    return () => {
      liveRef.current = false;
      readGeneration.current += 1;
      readersRef.current.forEach((reader) => reader.abort());
      readersRef.current.clear();
    };
  }, []);

  function addFiles(files: FileList | null): void {
    if (!files?.length) return;
    const remaining = Math.max(
      0,
      maxAttachments - attachmentRef.current.length - pendingRef.current,
    );
    const batch = Array.from(files);
    const includesSheet =
      allowRequirementSheets &&
      batch.some((file) => isRequirementSheetName(file.name));
    if (strictBatch || includesSheet) {
      const invalid = batch.find(
        (file) =>
          (!ACCEPTED_IMAGE_TYPES.includes(file.type) &&
            !(allowRequirementSheets && isRequirementSheetName(file.name))) ||
          !file.size ||
          file.size > 8 * 1024 * 1024,
      );
      if (invalid || batch.length > remaining) {
        const kind = includesSheet ? "素材" : "图片";
        const allowed = includesSheet
          ? "请选择 CSV/XLSX 需求表或 8 MiB 以内的参考图。"
          : "仅支持 8 MiB 以内的 PNG、JPEG、WebP、GIF。";
        const count = includesSheet ? "份素材" : "张参考图片";
        const error = invalid
          ? `${invalid.name} 格式或大小无效，本批${kind}未添加。${allowed}`
          : `最多添加 ${maxAttachments} ${count}，本批${kind}未添加。`;
        onStatus(error);
        onImportState?.(error);
        return;
      }
      const sourceKey = draftKey,
        generation = readGeneration.current;
      const isCurrent = () =>
        liveRef.current &&
        draftKeyRef.current === sourceKey &&
        readGeneration.current === generation;
      pendingRef.current += batch.length;
      setReadingFiles(pendingRef.current);
      onStatus("正在读取参考素材…");
      void readAttachmentBatch(
        batch,
        readersRef.current,
        allowRequirementSheets,
      )
        .then((added) => {
          if (!isCurrent()) return;
          const all = [...attachmentRef.current, ...added];
          const next = all.filter(
            (item, index) =>
              all.findIndex((entry) => entry.assetId === item.assetId) ===
              index,
          );
          if (next.length > callbacks.current.maxAttachments)
            throw new Error(
              `最多添加 ${callbacks.current.maxAttachments} 张参考图片，本批图片未添加。`,
            );
          attachmentRef.current = next;
          callbacks.current.onChange(next);
          callbacks.current.onImportState?.(null);
          callbacks.current.onStatus("");
        })
        .catch((error) => {
          if (!isCurrent()) return;
          const message =
            error instanceof Error
              ? error.message
              : "本批图片读取失败，未添加。";
          callbacks.current.onStatus(message);
          callbacks.current.onImportState?.(message);
        })
        .finally(() => {
          if (!isCurrent()) return;
          pendingRef.current = Math.max(0, pendingRef.current - batch.length);
          setReadingFiles(pendingRef.current);
        });
      return;
    }
    const accepted = batch.filter((file) => {
      const valid = ACCEPTED_IMAGE_TYPES.includes(file.type);
      if (!valid) onStatus(`${file.name} 格式不受支持。`);
      if (file.size > 8 * 1024 * 1024)
        onStatus(`${file.name} 超过 8MB，未添加。`);
      return valid && file.size <= 8 * 1024 * 1024;
    });
    if (accepted.length > remaining)
      onStatus(`最多添加 ${maxAttachments} 张参考图片。`);
    const selected = accepted.slice(0, remaining);
    pendingRef.current += selected.length;
    if (selected.length) {
      setReadingFiles(pendingRef.current);
      onStatus("正在读取参考素材…");
    }
    selected.forEach((file) => {
      const reader = new FileReader();
      const sourceDraftKey = draftKey;
      const sourceGeneration = readGeneration.current;
      const isCurrent = () =>
        liveRef.current &&
        draftKeyRef.current === sourceDraftKey &&
        readGeneration.current === sourceGeneration;
      readersRef.current.add(reader);
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        readersRef.current.delete(reader);
        if (!isCurrent()) return;
        pendingRef.current = Math.max(0, pendingRef.current - 1);
        setReadingFiles(pendingRef.current);
      };
      reader.onload = async () => {
        if (!isCurrent()) {
          finish();
          return;
        }
        try {
          const archived = await storeGeneratedAsset({
            source: String(reader.result),
            sourceKind: "upload",
            isAiGenerated: false,
            tags: ["参考素材"],
            sourceJobId: `upload-${crypto.randomUUID()}`,
          });
          if (!isCurrent()) return;
          const attachment: CreationAttachment = {
            id: `attachment-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            mime: file.type,
            size: file.size,
            assetId: archived.assetId,
            dataUrl:
              typeof reader.result === "string" ? reader.result : undefined,
          };
          const next = [...attachmentRef.current, attachment];
          if (next.length > callbacks.current.maxAttachments) {
            callbacks.current.onStatus(
              `最多添加 ${callbacks.current.maxAttachments} 张参考图片，${file.name} 未添加。`,
            );
            return;
          }
          attachmentRef.current = next;
          callbacks.current.onChange(next);
          if (pendingRef.current <= 1) {
            callbacks.current.onImportState?.(null);
            callbacks.current.onStatus("");
          }
        } catch {
          if (isCurrent())
            callbacks.current.onStatus(`${file.name} 本地归档失败，请重试。`);
        } finally {
          finish();
        }
      };
      reader.onerror = () => {
        finish();
        if (isCurrent())
          callbacks.current.onStatus(`${file.name} 读取失败，请重试。`);
      };
      reader.onabort = finish;
      reader.readAsDataURL(file);
    });
  }

  function setReference(src: string): void {
    const existing = attachmentRef.current;
    if (existing.some((attachment) => attachment.dataUrl === src)) {
      callbacks.current.onStatus("该图片已在参考列表中");
      return;
    }
    callbacks.current.onChange([
      ...existing.slice(-3),
      {
        id: `chat-ref-${Date.now()}`,
        name: "生成参考图",
        mime: "image/png",
        size: 0,
        role: "主体",
        dataUrl: src,
      },
    ]);
    callbacks.current.onStatus("已设为主体参考图");
  }

  return { fileInput, addFiles, readingFiles, setReference };
}
