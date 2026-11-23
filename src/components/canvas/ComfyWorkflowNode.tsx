import { useState } from "react";
import { flushSync } from "react-dom";
import type {
  CanvasCollectionItem,
  NodeEditingProps,
} from "../../domain/canvasItems.ts";
import { useComfyWorkflowNode } from "./useComfyWorkflowNode.ts";
import ComfyWorkflowEditor from "./ComfyWorkflowEditor.tsx";
import {
  ComfyWorkflowParameters,
  mediaFormTitle,
  ComfyWorkflowConnection,
  ComfyOfflineActions,
  getComfyStatusText,
} from "../../features/comfyui/index.ts";

const LOCAL_STARTER = "kk:local-starter";

export default function ComfyWorkflowNode({
  item,
  editing,
}: {
  item: CanvasCollectionItem;
  editing: NodeEditingProps;
}) {
  const state = useComfyWorkflowNode(item, editing),
    [settingsOpen, setSettingsOpen] = useState(false),
    [open, setOpen] = useState<boolean>(),
    [guideOpen, setGuideOpen] = useState(false);
  const desktop = Boolean(state.host?.runtime.desktop);
  const workflowLocked =
    state.working || Boolean(item.comfyWorkflow?.submission);
  const canCancel = Boolean(item.comfyWorkflow?.submission?.promptId);
  const activeRecord = state.activeRecord;
  const records =
    activeRecord &&
    !state.records.some((record) => record.id === activeRecord.id)
      ? [activeRecord, ...state.records]
      : state.records;
  const mediaTitle =
    item.comfyWorkflow?.parametersOpen && activeRecord
      ? mediaFormTitle(activeRecord.workflow)
      : undefined;
  const showSetup = !mediaTitle || settingsOpen;
  const generateButton = (
    <button
      className={
        mediaTitle
          ? "kk-button kk-button--primary"
          : "kk-button kk-button--secondary"
      }
      disabled={
        !state.status.ready ||
        state.working ||
        (!canCancel && (workflowLocked || !item.comfyWorkflow?.workflowId))
      }
      onClick={() => void (canCancel ? state.cancel() : state.run())}
    >
      {canCancel ? "取消此任务" : "快速生成"}
    </button>
  );
  return (
    <article
      className="comfy-workflow-node"
      data-media-form={mediaTitle ? true : undefined}
      data-testid="comfy-workflow-node"
      onPointerDown={stopControlEvent}
      onKeyDown={stopControlEvent}
    >
      {mediaTitle && (
        <header className="comfy-media-heading">
          <strong>{mediaTitle}</strong>
          <button
            type="button"
            className="kk-button kk-button--ghost"
            aria-expanded={settingsOpen}
            onClick={() => setSettingsOpen(!settingsOpen)}
          >
            工作流设置
          </button>
        </header>
      )}
      {showSetup && (
        <>
          <div className="comfy-workflow-info">
            {!mediaTitle && <strong>ComfyUI 工作流</strong>}
            <div className="comfy-workflow-meta">
              <label className="comfy-workflow-picker">
                工作流：
                <select
                  aria-label="选择 ComfyUI 工作流"
                  disabled={workflowLocked}
                  value={item.comfyWorkflow?.workflowId ?? ""}
                  onFocus={state.refresh}
                  onChange={(e) => {
                    setSettingsOpen(false);
                    if (e.target.value === LOCAL_STARTER)
                      void state.prepareStarter();
                    else if (e.target.value === "kk:multi-shot")
                      void state.prepareStarter("shots");
                    else if (e.target.value === "kk:song")
                      void state.prepareStarter("song");
                    else if (e.target.value === "kk:gif")
                      void state.prepareStarter("gif");
                    else state.chooseWorkflow(e.target.value);
                  }}
                >
                  <option value="">选择已保存工作流</option>
                  {desktop && (
                    <option
                      value={LOCAL_STARTER}
                      disabled={!state.status.ready}
                    >
                      从本机模型创建文生图
                    </option>
                  )}
                  {desktop && (
                    <option
                      value="kk:multi-shot"
                      disabled={!state.status.ready}
                    >
                      从本机模型创建多镜头视频
                    </option>
                  )}
                  {desktop && (
                    <option value="kk:gif" disabled={!state.status.ready}>
                      从本机模型创建循环动图
                    </option>
                  )}
                  {desktop && (
                    <option value="kk:song" disabled={!state.status.ready}>
                      从本机模型创建歌曲
                    </option>
                  )}
                  {records.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label
                className="kk-button kk-button--secondary comfy-workflow-import-btn"
                title="导入本地工作流 JSON"
              >
                <input
                  type="file"
                  disabled={workflowLocked}
                  accept=".json"
                  style={{ display: "none" }}
                  aria-label="导入工作流 JSON"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void state.importWorkflowFile(file);
                    e.target.value = "";
                  }}
                />
                导入工作流
              </label>
              <p role="status" title={state.message}>
                {getComfyStatusText(
                  state.status,
                  state.message,
                  state.savedRoot,
                )}
              </p>
            </div>
          </div>
          <div className="comfy-workflow-actions">
            <button
              className="kk-button kk-button--secondary"
              disabled={!state.status.ready || state.working}
              onClick={() => setOpen(true)}
            >
              进入工作流
            </button>
            {!mediaTitle && generateButton}
            <ComfyOfflineActions
              desktop={desktop}
              status={state.status}
              working={state.working}
              savedRoot={state.savedRoot}
              guideOpen={guideOpen}
              onStartSaved={() => void state.startSavedDirectory()}
              onChoose={() => void state.chooseDirectory()}
              onToggleGuide={() => setGuideOpen((v) => !v)}
            />
          </div>
          <ComfyWorkflowConnection
            key={item.comfyWorkflow?.endpoint}
            endpoint={item.comfyWorkflow?.endpoint}
            disabled={workflowLocked}
            onConnect={state.connect}
            onStart={
              desktop
                ? () =>
                    void (state.savedRoot
                      ? state.startSavedDirectory()
                      : state.chooseDirectory())
                : undefined
            }
          />
        </>
      )}
      {activeRecord && mediaTitle && (
        <>
          <ComfyWorkflowParameters
            record={activeRecord}
            onChange={state.updateRecord}
            disabled={workflowLocked}
          />
          <footer className="comfy-media-footer">
            {!showSetup &&
              (!state.status.ready ||
                (state.message && !state.message.startsWith("已准备"))) && (
                <p role="status">
                  {getComfyStatusText(
                    state.status,
                    state.message,
                    state.savedRoot,
                  )}
                </p>
              )}
            {generateButton}
          </footer>
        </>
      )}
      {activeRecord && !mediaTitle && (
        <details
          className="comfy-node-parameters"
          open={Boolean(item.comfyWorkflow?.parametersOpen)}
          onToggle={(event) => {
            const parametersOpen = event.currentTarget.open;
            if (parametersOpen !== Boolean(item.comfyWorkflow?.parametersOpen))
              editing.onChange({
                comfyWorkflow: { ...item.comfyWorkflow, parametersOpen },
              });
          }}
        >
          <summary>参数微调</summary>
          <ComfyWorkflowParameters
            record={activeRecord}
            onChange={state.updateRecord}
            disabled={workflowLocked}
          />
        </details>
      )}
      {guideOpen && !state.status.ready && desktop && (
        <aside
          className="comfy-workflow-guide"
          role="region"
          aria-label="ComfyUI 安装指南"
        >
          <strong>未安装？获取 ComfyUI</strong>
          <a
            href="https://comfy.org/download/"
            target="_blank"
            rel="noreferrer"
          >
            打开 ComfyUI 官方下载页
          </a>
          <ol>
            <li>下载 Desktop 或 Portable，并完成首次启动。</li>
            <li>把模型放进 ComfyUI 的 models 文件夹。</li>
            <li>回到这里，选择包含 models 文件夹的目录。</li>
          </ol>
        </aside>
      )}
      {!desktop && <p>请在桌面客户端连接本地 ComfyUI</p>}
      {open !== undefined && (
        <ComfyWorkflowEditor
          open={open}
          clientId={state.clientId + "-editor"}
          workflowRecord={activeRecord}
          runtime={state.runtime ?? state.host?.runtime}
          savedRoot={state.savedRoot}
          onSave={async (record) => {
            flushSync(() => state.updateRecord(record));
            await state.host?.flush();
          }}
          onBack={() => setOpen(false)}
        />
      )}
    </article>
  );
}

function stopControlEvent(event: {
  target: EventTarget | null;
  stopPropagation: () => void;
}): void {
  if (
    event.target instanceof Element &&
    event.target.closest("button,select,input,textarea")
  )
    event.stopPropagation();
}
