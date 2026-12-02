import type { AgentConversationProps } from "./AgentConversationMessages";
import { Select } from "./ui";

export default function AgentReferenceSection({
  canvasImages,
  disabled,
  onSelect,
}: {
  canvasImages?: AgentConversationProps["canvasImages"];
  disabled: boolean;
  onSelect: (id: string) => void;
}) {
  if (!canvasImages?.length) return null;
  return (
    <section
      className="agent-reference-region"
      aria-label="Agent 参考图"
      data-pencil-node="DxEwf"
    >
      <div className="agent-reference-picker">
        <Select
          aria-label="引用画布图片"
          value=""
          disabled={disabled}
          onChange={onSelect}
          placeholder="从当前画布归档选择"
          options={canvasImages.map((item) => ({
            value: item.id,
            label: item.title,
          }))}
        />
      </div>
    </section>
  );
}
