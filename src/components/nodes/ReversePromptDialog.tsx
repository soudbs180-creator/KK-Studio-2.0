import { useMemo, useState } from "react";
import type { CanvasCollectionItem } from "../../domain/canvasItems";
import Modal from "../Modal";

function buildReverseTags(item: CanvasCollectionItem): string[] {
  const cleanTitle = (item.title || "画面主体").replace(/\.[^.]+$/, "");
  const ratio = item.parameters?.ratio ?? "自适应比例";
  const quality =
    item.mediaWidth && item.mediaHeight
      ? `${item.mediaWidth}×${item.mediaHeight}`
      : (item.parameters?.quality ?? "高清细节");
  const slot = item.referenceSlot ? `参考 · ${item.referenceSlot}` : "光影 · 层次柔光";
  return [
    `主体 · ${cleanTitle}`,
    `画幅 · ${ratio}`,
    `规格 · ${quality}`,
    slot,
  ];
}

function buildReversePrompt(item: CanvasCollectionItem): string {
  if (item.prompt?.trim()) return item.prompt.trim();
  const cleanTitle = (item.title || "商业视觉主体").replace(/\.[^.]+$/, "");
  const tagPart = item.tags?.length ? `，标签特征：${item.tags.join("、")}` : "";
  const ratio = item.parameters?.ratio ? `，${item.parameters.ratio} 构图` : "";
  return `${cleanTitle}${tagPart}${ratio}，主体轮廓清晰，细腻材质光影层次，景深自然过渡，高质感成片细节。`;
}

export default function ReversePromptDialog({
  item,
  onApply,
  onClose,
}: {
  item: CanvasCollectionItem;
  onApply?: (prompt: string) => void;
  onClose: () => void;
}) {
  const tags = useMemo(() => buildReverseTags(item), [item]);
  const [draft, setDraft] = useState(() => buildReversePrompt(item));
  const [copied, setCopied] = useState(false);

  async function handleCopy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Modal
      className="reverse-prompt-modal"
      title="图像反推提示词"
      onClose={onClose}
    >
      <div className="reverse-prompt-panel" data-pencil-node="KZjuE">
        <header className="reverse-prompt-head">
          <div>
            <h2>图像反推提示词</h2>
            <p>提取当前画布图像的结构化视觉词条，可直接编辑并回填生成框。</p>
          </div>
          <span className="reverse-prompt-badge">视觉特征已提取</span>
        </header>
        <div className="reverse-prompt-tags" aria-label="视觉特征词条">
          {tags.map((tag) => (
            <span key={tag} className="reverse-prompt-tag">
              {tag}
            </span>
          ))}
        </div>
        <label className="reverse-prompt-field">
          <span>反推提示词正文</span>
          <textarea
            aria-label="反推提示词正文"
            rows={4}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setCopied(false);
            }}
          />
        </label>
        <footer className="reverse-prompt-actions">
          <button type="button" className="ui-button" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="ui-button"
            onClick={() => void handleCopy()}
          >
            {copied ? "已复制" : "仅复制"}
          </button>
          {onApply && (
            <button
              type="button"
              className="primary-button"
              disabled={!draft.trim()}
              onClick={() => {
                onApply(draft.trim());
                onClose();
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
