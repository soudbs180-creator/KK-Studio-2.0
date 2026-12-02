export default function ConversationTaskApproval({
  onConfirm,
  onCancel,
}: {
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="chat-approval"
      role="group"
      aria-label="确认执行任务"
      data-pencil-node="K90Vg"
    >
      <div className="chat-approval-head">
        <strong>多步编排派发 · 执行确认门</strong>
        <span>将使用当前项目模型执行这条任务。</span>
      </div>
      <div className="chat-approval-actions">
        <button type="button" className="ui-button" onClick={onCancel}>
          取消
        </button>
        <button type="button" className="primary-button" onClick={onConfirm}>
          确认执行
        </button>
      </div>
    </div>
  );
}
