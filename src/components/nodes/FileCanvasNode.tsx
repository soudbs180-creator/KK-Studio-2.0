import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { readSheetRows } from "../../features/creation/index.ts";
import {
  CANVAS_DOCUMENT_ACCEPT,
  XLSX_MIME,
} from "../../../packages/creation-contracts/documentAssets.ts";
import type { CanvasCollectionItem } from "../../domain/canvasItems";
import {
  loadCanvasFile,
  openNativeCanvasPdf,
  storeCanvasFile,
  usesNativeAssets,
} from "../../features/creation/index.ts";
import {
  downloadFileBlob,
  storeLibraryFile,
} from "../../features/projects/index.ts";
import Modal from "../../shared/ui/Dialog";
import CanvasAgentAction from "../canvas/CanvasAgentAction";
import ImageSelectionToolbar from "../canvas/ImageSelectionToolbar";
import UiIcon from "../UiIcon";
import CanvasCardHeader from "./CanvasCardHeader";

const PREVIEW_BYTES = 256 * 1024;
type FilePreview = { blob: Blob; text?: string; url?: string };

export default function FileCanvasNode({
  item,
  selected,
  onChange,
}: {
  item: CanvasCollectionItem;
  selected: boolean;
  onChange: (change: Partial<CanvasCollectionItem>) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState<FilePreview>();
  const pdfUrl = preview?.url;
  useEffect(
    () => () => {
      active.current?.abort();
    },
    [],
  );
  useEffect(
    () => () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    },
    [pdfUrl],
  );

  async function perform(
    work: (signal: AbortSignal) => Promise<void>,
    reselectOnFailure = false,
  ) {
    if (active.current) return;
    const operation = new AbortController();
    active.current = operation;
    setFeedback("");
    setFailed(false);
    setBusy(true);
    try {
      await work(operation.signal);
    } catch (error) {
      if (operation.signal.aborted) return;
      if (reselectOnFailure) setFailed(true);
      setFeedback(
        error instanceof Error
          ? error.message
          : typeof error === "string"
            ? error
            : "文件操作失败，请重试。",
      );
    } finally {
      active.current = null;
      if (!operation.signal.aborted) setBusy(false);
    }
  }

  function withOriginal(
    work: (original: Blob, signal: AbortSignal) => Promise<void> | void,
  ) {
    if (!item.assetId) return;
    const id = item.assetId;
    void perform(async (signal) => {
      const original = await loadCanvasFile(id).catch((error: unknown) => {
        if (!signal.aborted) setFailed(true);
        throw error;
      });
      if (!signal.aborted) await work(original, signal);
    });
  }

  const ready = Boolean(item.assetId);
  const canOpen = ready && !failed;
  const isPdf = /\.pdf$/i.test(item.title);
  const nativePdf = usesNativeAssets() && isPdf;
  return (
    <div
      className="canvas-media-card"
      data-pencil-node="tbZIJ"
      data-file-state={
        !ready || failed
          ? busy
            ? "UwuEg"
            : failed
              ? "DFQVf"
              : "o9Ofy3"
          : undefined
      }
    >
      <CanvasCardHeader
        item={failed && !ready ? { ...item, title: "文件未能读取" } : item}
        showMeta={false}
        pencilNode="EwaDJ"
      />
      <div
        ref={body}
        className="canvas-card-body canvas-file-body"
        data-pencil-node="FOywU"
      >
        <UiIcon name="file-text" size={28} />
        <input
          ref={input}
          type="file"
          aria-label="文件原件"
          hidden
          accept={CANVAS_DOCUMENT_ACCEPT}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!file) return;
            void perform(async (signal) => {
              const assetId = await storeCanvasFile(file);
              if (!signal.aborted) onChange({ assetId, title: file.name });
            }, true);
          }}
        />
        <button
          type="button"
          className="kk-button kk-button--secondary canvas-file-open"
          data-kk-action={canOpen ? "canvas.file.open" : "canvas.file.choose"}
          data-pencil-node={canOpen ? "aZr3j" : undefined}
          disabled={busy}
          onClick={() => {
            if (!canOpen) {
              input.current?.click();
              return;
            }
            if (nativePdf && item.assetId) {
              const assetId = item.assetId;
              void perform(async () => openNativeCanvasPdf(assetId));
              return;
            }
            withOriginal(async (blob, signal) => {
              const text =
                blob.type === XLSX_MIME
                  ? (await readSheetRows({ name: item.title }, blob))
                      .map((row) => row.join("\t"))
                      .join("\n")
                      .slice(0, PREVIEW_BYTES)
                  : blob.type === "text/plain"
                    ? await blob.slice(0, PREVIEW_BYTES).text()
                    : undefined;
              if (signal.aborted) return;
              setPreview({
                blob,
                text,
                url: text === undefined ? URL.createObjectURL(blob) : undefined,
              });
            });
          }}
        >
          {busy
            ? "正在读取…"
            : failed
              ? "重新选择文件"
              : ready
                ? "打开文件"
                : "选择文件"}
        </button>
        {feedback && (
          <span className="canvas-file-feedback" role="status">
            {feedback}
          </span>
        )}
      </div>
      <ImageSelectionToolbar
        anchor={body}
        selected={selected && ready}
        title={item.title}
        label={`文件操作：${item.title}`}
        pencilNode="CPAuZ"
      >
        <button
          type="button"
          className="kk-button"
          data-pencil-node="TuGfO"
          data-kk-action="canvas.file.download"
          disabled={busy}
          onClick={() =>
            withOriginal((blob) => downloadFileBlob(blob, item.title))
          }
        >
          下载
        </button>
        <button
          type="button"
          className="kk-button"
          data-pencil-node="PxcN9"
          data-kk-action="canvas.file.save-asset"
          disabled={busy}
          onClick={() =>
            withOriginal(async (blob, signal) => {
              await storeLibraryFile(
                new File([blob], item.title, { type: blob.type }),
              );
              if (!signal.aborted) setFeedback("已存入项目库 · 文件");
            })
          }
        >
          存为资产
        </button>
        <CanvasAgentAction
          id={item.id}
          pencilNode="qZMTQ"
          kind="file"
          isTextFile={!isPdf}
        />
      </ImageSelectionToolbar>
      {preview &&
        createPortal(
          <Modal
            title={item.title}
            onClose={() => setPreview(undefined)}
            className="canvas-file-preview"
          >
            <h2>{item.title}</h2>
            {preview.text !== undefined && <pre>{preview.text}</pre>}
            {preview.text !== undefined &&
              preview.blob.size > PREVIEW_BYTES && (
                <p>预览显示前 256 KiB，下载可查看完整原件。</p>
              )}
            <footer>
              {preview.url && (
                <a
                  className="kk-button kk-button--secondary"
                  href={preview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  查看 PDF
                </a>
              )}
              <button
                type="button"
                className="kk-button kk-button--secondary"
                onClick={() => downloadFileBlob(preview.blob, item.title)}
              >
                下载原件
              </button>
              <button
                type="button"
                className="kk-button kk-button--secondary"
                onClick={() => setPreview(undefined)}
              >
                关闭
              </button>
            </footer>
          </Modal>,
          document.body,
        )}
    </div>
  );
}
