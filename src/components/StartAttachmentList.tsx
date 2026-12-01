import type { CreationAttachment } from "../features/creation/index.ts";
import { isRequirementSheet } from "../features/creation/index.ts";
import UiIcon from "./UiIcon";

export default function StartAttachmentList({
  attachments,
  onRemove,
}: {
  attachments: CreationAttachment[];
  onRemove: (id: string) => void;
}) {
  if (!attachments.length) return null;
  return (
    <div className="start-attachment-row" aria-label="已添加的参考素材">
      {attachments.map((attachment) => (
        <span
          key={attachment.id}
          className="start-attachment-thumb"
          data-pencil-node="an9LY"
          title={attachment.name}
        >
          {isRequirementSheet(attachment) ? (
            <span className="start-sheet-preview">
              <UiIcon name="file-text" size={20} />
              <span>{attachment.name}</span>
            </span>
          ) : (
            <img src={attachment.dataUrl} alt="" />
          )}
          <button
            type="button"
            aria-label={`移除素材 ${attachment.name}`}
            onClick={() => onRemove(attachment.id)}
          >
            ×
          </button>
        </span>
      ))}
    </div>
  );
}
