import type {
  StageWorkItem,
  StageWorkItemKind,
  StageWorkItemStatus,
} from "../domain/stagePlan.ts";

const workStatusLabels: Record<StageWorkItemStatus, string> = {
  queued: "待执行",
  running: "执行中",
  partial: "部分成功",
  succeeded: "已成功",
  failed: "失败",
  cancelled: "已取消",
};
const workKindLabels: Record<StageWorkItemKind, string> = {
  text: "文本",
  image: "图片",
  video: "视频",
  audio: "音频",
  merge: "合并",
};
export default function StagePlanWorkItems({
  items,
  finish,
}: {
  items: StageWorkItem[];
  finish: boolean;
}) {
  return (
    <ul className="stage-work-items">
      {items.map((item, index) => (
        <li key={item.id}>
          <div className="stage-work-item-heading">
            <strong>
              {index + 1} ·{" "}
              {item.visualStep?.kind === "review"
                ? "视觉审核"
                : workKindLabels[item.kind]}
            </strong>
            <span>{workStatusLabels[item.status]}</span>
          </div>
          {(!finish || !item.reworkPrompt) && <p>{item.prompt}</p>}
          {item.reworkPrompt && (
            <p>
              {finish ? item.reworkPrompt : `返工指令：${item.reworkPrompt}`}
            </p>
          )}
          {item.error && (
            <p className="stage-plan-error">失败原因：{item.error}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
