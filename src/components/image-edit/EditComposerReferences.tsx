import type { CanvasReference } from "../../domain/canvasItems.ts";
import {
  nextColorLabel,
  tagColor,
  type MaskRegion,
} from "../../features/image-edit/index.ts";
export default function EditComposerReferences({
  confirmed,
  references,
  onRegion,
  onReferences,
  loading,
}: {
  confirmed: MaskRegion[];
  references: CanvasReference[];
  onRegion: (region: MaskRegion) => void;
  onReferences: (references: CanvasReference[]) => void;
  loading: boolean;
}) {
  return (
    <div className="image-edit-tags">
      {confirmed.map((region) => (
        <button
          key={region.id}
          type="button"
          style={{ backgroundColor: tagColor(region.color!) }}
          onClick={() => onRegion(region)}
        >
          {nextColorLabel(region.colorName!, region.number!)} ·{" "}
          {region.instruction}
        </button>
      ))}
      {references.map((ref, i) => (
        <span key={ref.assetId ?? i}>
          <img src={ref.preview} alt={ref.title} />
          <button
            type="button"
            aria-label={`移除参考图${i + 1}`}
            disabled={loading}
            onClick={() =>
              onReferences(references.filter((_, index) => index !== i))
            }
          >
            ×
          </button>
        </span>
      ))}
    </div>
  );
}
