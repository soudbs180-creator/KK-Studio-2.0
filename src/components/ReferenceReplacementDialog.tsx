import { useReferenceReplacementAnalysis } from "./useReferenceReplacementAnalysis.ts";
import { useEffect, useRef, useState } from "react";
import Modal from "../shared/ui/Dialog.tsx";
import type { CanvasCollectionItem } from "../domain/canvasItems.ts";
import {
  buildMultiReferenceMatrix,
  referenceReplacementConnections,
  resolveConfirmedReferenceSelection,
} from "../features/agent/index.ts";
import type { AgentConversationProps } from "./AgentConversationMessages.tsx";
import ReferenceProtectionPreview from "./ReferenceProtectionPreview.tsx";

type Replacement = NonNullable<AgentConversationProps["referenceReplacement"]>;
export default function ReferenceReplacementDialog({
  context,
  sources,
  onClose,
}: {
  context: Replacement;
  sources: CanvasCollectionItem[];
  onClose: () => void;
}) {
  const [connections] = useState(() => referenceReplacementConnections());
  const [visionId, setVisionId] = useState(
    connections.vision.length === 1 ? connections.vision[0].id : "",
  );
  const [imageId, setImageId] = useState(
    connections.image.length === 1 ? connections.image[0].id : "",
  );
  const [selected, setSelected] = useState<string[]>(
    sources.length === 1 ? [sources[0].id] : [],
  );
  const [prompt, setPrompt] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submission = useRef<AbortController | null>(null);
  const vision = connections.vision.find(
    (connection) => connection.id === visionId,
  );
  const image = connections.image.find(
    (connection) => connection.id === imageId,
  );
  const {
    rows,
    analyzing,
    analyze,
    cancelAnalysis,
    reset,
    confirm,
    updateDiagnosis,
  } = useReferenceReplacementAnalysis(sources, selected, vision);
  const confirmed = rows.filter(
    (row) => row.status === "ready" && row.confirmed,
  );
  const title = selected.length > 1 ? "批量参考图替换" : "参考图替换";
  useEffect(
    () => () => {
      submission.current?.abort();
    },
    [],
  );

  function changeIds(ids: string[]) {
    reset();
    setSelected(ids);
    setError("");
  }

  async function submit() {
    if (!image || !confirmed.length || !prompt.trim() || submission.current)
      return;
    const controller = new AbortController();
    submission.current = controller;
    setSubmitting(true);
    setError("");
    try {
      const matrix = buildMultiReferenceMatrix(
        confirmed.map((row) => row.diagnosis!.report),
      );
      const plan = resolveConfirmedReferenceSelection(
        matrix,
        confirmed.map((row) => row.source.id),
        { confirmed: true },
      );
      await context.submit({
        projectId: context.projectId,
        chatId: context.chatId,
        prompt: prompt.trim(),
        selection: plan.replacements.map(({ referenceId }) => ({
          itemId: referenceId,
          diagnosis: confirmed.find((row) => row.source.id === referenceId)!
            .diagnosis!,
        })),
        connection: image,
        signal: controller.signal,
      });
      onClose();
    } catch (failure) {
      if (!controller.signal.aborted)
        setError(failure instanceof Error ? failure.message : "替换提交失败。");
    } finally {
      if (submission.current === controller) submission.current = null;
      setSubmitting(false);
    }
  }

  return (
    <Modal
      title={title}
      onClose={onClose}
      className="reference-replacement-dialog"
    >
      <header data-pencil-node={selected.length > 1 ? "trfbj" : "Gdz27"}>
        <div>
          <h2>{title}</h2>
          <p>分析原图，确认保护范围后开始替换。</p>
        </div>
        <button className="kk-button kk-button--tertiary" onClick={onClose}>
          关闭
        </button>
      </header>
      <div className="reference-replacement-body">
        <details className="reference-replacement-setup" open={!rows.length}>
          <summary>参考原图与处理连接</summary>
          <fieldset disabled={submitting}>
            <legend>原始参考图</legend>
            {sources.map((source) => (
              <label key={source.id} className="reference-replacement-choice">
                <input
                  type="checkbox"
                  checked={selected.includes(source.id)}
                  disabled={
                    !selected.includes(source.id) && selected.length >= 6
                  }
                  onChange={(event) =>
                    changeIds(
                      event.target.checked
                        ? [...selected, source.id]
                        : selected.filter((id) => id !== source.id),
                    )
                  }
                />
                {source.title}
              </label>
            ))}
          </fieldset>
          <fieldset disabled={submitting}>
            <legend>处理连接</legend>
            <label>
              视觉模型
              <select
                aria-label="视觉模型"
                value={visionId}
                onChange={(event) => {
                  setVisionId(event.target.value);
                  changeIds(selected);
                }}
              >
                <option value="">选择视觉连接</option>
                {connections.vision.map((connection) => (
                  <option key={connection.id} value={connection.id}>
                    {connection.displayName} · {connection.model}
                  </option>
                ))}
              </select>
            </label>
            <label>
              替换模型
              <select
                aria-label="替换模型"
                value={imageId}
                onChange={(event) => setImageId(event.target.value)}
              >
                <option value="">选择图片编辑连接</option>
                {connections.image.map((connection) => (
                  <option key={connection.id} value={connection.id}>
                    {connection.displayName} · {connection.model}
                  </option>
                ))}
              </select>
            </label>
            {!connections.vision.length && (
              <p>请在模型设置中添加支持图片输入的 OpenAI 兼容聊天连接。</p>
            )}
            {!connections.image.length && (
              <p>请在模型设置中为图片连接声明参考图编辑或蒙版编辑能力。</p>
            )}
            {vision && <p>开始分析会将所选原图发送给 {vision.displayName}。</p>}
          </fieldset>
        </details>
        <div className="reference-replacement-actions">
          <button
            className="kk-button kk-button--secondary"
            disabled={!vision || !selected.length || analyzing || submitting}
            onClick={() => void analyze(selected)}
          >
            开始分析
          </button>
          {analyzing && (
            <button
              className="kk-button kk-button--secondary"
              onClick={cancelAnalysis}
            >
              取消分析
            </button>
          )}
        </div>
        {rows.map((row) => (
          <section
            key={row.source.id}
            className="reference-replacement-row"
            data-pencil-node="YMVAK"
            aria-label={row.source.title + " 诊断"}
          >
            <h3>{row.source.title}</h3>
            <p role="status">
              {
                {
                  analyzing: "正在分析，原图保留。",
                  ready: row.diagnosis?.evaluation.directReplaceApproved
                    ? "已准备好"
                    : "已准备好，请复核保护范围",
                  failed: "分析失败",
                  cancelled: "分析已取消",
                  skipped: "已跳过，请更换图片",
                }[row.status]
              }
            </p>
            {row.error && <p role="alert">{row.error}</p>}
            {["failed", "cancelled"].includes(row.status) && (
              <button
                className="kk-button kk-button--secondary"
                disabled={analyzing || !vision || submitting}
                onClick={() => void analyze([row.source.id])}
              >
                重试分析
              </button>
            )}
            {row.status === "ready" && row.diagnosis && (
              <fieldset disabled={submitting}>
                <legend>主体与保护区</legend>
                <ReferenceProtectionPreview
                  diagnosis={row.diagnosis}
                  onChange={(diagnosis) => updateDiagnosis(row, diagnosis)}
                />
                <label className="reference-replacement-choice">
                  <input
                    type="checkbox"
                    checked={row.confirmed ?? false}
                    onChange={(event) => confirm(row, event.target.checked)}
                  />
                  确认 {row.source.title} 的保护范围
                </label>
              </fieldset>
            )}
          </section>
        ))}
        <label className="reference-replacement-prompt">
          替换要求
          <textarea
            value={prompt}
            maxLength={1800}
            disabled={submitting}
            onChange={(event) => setPrompt(event.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
      </div>
      <footer className="reference-replacement-actions">
        <button className="kk-button kk-button--secondary" onClick={onClose}>
          取消
        </button>
        <button
          className="kk-button kk-button--primary"
          disabled={
            !image ||
            !prompt.trim() ||
            !confirmed.length ||
            analyzing ||
            submitting
          }
          onClick={() => void submit()}
        >
          {submitting
            ? "正在提交…"
            : selected.length > 1
              ? "开始替换 " + confirmed.length + " 张"
              : "开始替换"}
        </button>
      </footer>
    </Modal>
  );
}
