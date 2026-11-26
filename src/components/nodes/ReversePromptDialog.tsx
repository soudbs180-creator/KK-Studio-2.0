import { useContext, useEffect, useRef, useState } from "react";
import type { CanvasCollectionItem } from "../../domain/canvasItems";
import { CanvasImageCommandContext } from "../../runtime/canvasCommandRuntime.tsx";
import Modal from "../Modal";

export default function ReversePromptDialog({
  item,
  onApply,
  onClose,
}: {
  item: CanvasCollectionItem;
  onApply?: (prompt: string) => void;
  onClose: () => void;
}) {
  const vision = useContext(CanvasImageCommandContext)?.visionCaption;
  const [connections] = useState(() => vision?.connections() ?? []);
  const [connectionId, setConnectionId] = useState(() =>
    connections.length === 1 ? connections[0].id : "",
  );
  const [draft, setDraft] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [copied, setCopied] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  const assetId = item.assetId;
  const noConnection = !vision || connections.length === 0;
  const canUse = ready && Boolean(draft.trim()) && !busy;
  let status = "确认后分析原图";
  if (!assetId) status = "请先导入并归档原图";
  else if (noConnection) status = "尚未配置视觉连接";
  if (ready) status = "视觉特征已提取";
  if (busy) status = "正在等待确认或分析原图";
  if (feedback) status = feedback;

  async function analyze() {
    if (!vision || !assetId || !connectionId || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setReady(false);
    setDraft("");
    setFeedback("");
    setCopied(false);
    try {
      const result = await vision.analyze(
        assetId,
        connectionId,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setDraft(result);
      setReady(true);
    } catch (error) {
      if (!controller.signal.aborted)
        setFeedback(
          error instanceof Error ? error.message : "原图分析失败，请重试。",
        );
    } finally {
      if (active.current === controller) active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function handleCopy(): Promise<void> {
    if (!canUse) return;
    try {
      await navigator.clipboard.writeText(draft.trim());
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  function close() {
    active.current?.abort();
    onClose();
  }

  return (
    <Modal
      className="reverse-prompt-modal"
      title="图像反推提示词"
      onClose={close}
    >
      <div className="reverse-prompt-panel" data-pencil-node="KZjuE">
        <header className="reverse-prompt-head">
          <div>
            <h2>图像反推提示词</h2>
            <p>选择视觉连接分析当前原图，结果可编辑并填回生成框。</p>
          </div>
          <span className="reverse-prompt-badge" role="status">
            {status}
          </span>
        </header>
        {!noConnection && (
          <label className="reverse-prompt-field">
            <span>视觉连接</span>
            <select
              value={connectionId}
              disabled={busy}
              onChange={(event) => {
                setConnectionId(event.target.value);
                setReady(false);
                setDraft("");
                setFeedback("");
                setCopied(false);
              }}
            >
              <option value="">选择视觉连接</option>
              {connections.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="reverse-prompt-field">
          <span>反推提示词正文</span>
          <textarea
            aria-label="反推提示词正文"
            rows={4}
            value={draft}
            readOnly={!ready || busy}
            onChange={(event) => {
              setDraft(event.target.value);
              setCopied(false);
            }}
          />
        </label>
        <footer className="reverse-prompt-actions">
          <button type="button" className="ui-button" onClick={close}>
            取消
          </button>
          <button
            type="button"
            className="ui-button"
            disabled={!assetId || noConnection || !connectionId || busy}
            onClick={() => void analyze()}
          >
            分析原图
          </button>
          <button
            type="button"
            className="ui-button"
            disabled={!canUse}
            onClick={() => void handleCopy()}
          >
            {copied ? "已复制" : "仅复制"}
          </button>
          {onApply && (
            <button
              type="button"
              className="primary-button"
              disabled={!canUse}
              onClick={() => {
                onApply(draft.trim());
                close();
              }}
            >
              填入生成框
            </button>
          )}
        </footer>
      </div>
    </Modal>
  );
}
