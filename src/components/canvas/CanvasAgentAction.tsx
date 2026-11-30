import { useContext, useState } from "react";
import { CanvasImageCommandContext } from "../../features/creation/index.ts";
import UiIcon from "../UiIcon";

export default function CanvasAgentAction({
  id,
  pencilNode,
  kind,
}: {
  id: string;
  pencilNode: string;
  kind: string;
}) {
  const command = useContext(CanvasImageCommandContext);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const supported = kind === "image" || kind === "text";
  return (
    <button
      type="button"
      className="kk-button media-toolbar-icon"
      data-pencil-node={pencilNode}
      aria-label="添加到Agent对话"
      aria-description={feedback || undefined}
      disabled={busy || !supported || !command?.addToAgent}
      title={
        feedback ||
        (supported
          ? "加入当前Agent草稿，不自动发送"
          : "当前Agent附件仅支持图片；音视频附件尚未接入。")
      }
      onClick={() => {
        if (!command?.addToAgent) return;
        setBusy(true);
        void command
          .addToAgent(id)
          .then(setFeedback, () => setFeedback("素材添加失败，草稿已保留。"))
          .finally(() => setBusy(false));
      }}
    >
      <UiIcon name="message-square-plus" size={16} />
    </button>
  );
}
