import { useContext } from "react";
import { InlineImageOperation } from "../../features/image-edit/index.ts";
import { CanvasImageNodeContext } from "../../features/creation/index.ts";
import ImageEditor from "../image-edit/ImageEditor.tsx";
import type { EditorMode } from "../image-edit/ImageEditorHeader.tsx";
import type { CanvasReference } from "../../domain/canvasItems";
import { useAvailableImageHeight } from "../../features/image-edit/index.ts";

export default function ImageRedrawDialog({
  onClose,
  references,
  initialMode = "redraw",
}: {
  onClose: () => void;
  references?: CanvasReference[];
  initialMode?: EditorMode;
}) {
  const source = useContext(CanvasImageNodeContext);
  const height = useAvailableImageHeight();
  return (
    <InlineImageOperation
      sourceId={source?.id ?? ""}
      title={
        { redraw: "局部重绘", crop: "裁切", upscale: "高清增强" }[initialMode]
      }
      onClose={onClose}
      className="redraw-modal image-edit-modal"
      style={height}
    >
      <div className="image-editor-host" style={height}>
        {source ? (
          <ImageEditor
            source={source}
            references={references}
            initialMode={initialMode}
            onClose={onClose}
          />
        ) : (
          <p role="status">图片来源已失效，请重新打开。</p>
        )}
      </div>
    </InlineImageOperation>
  );
}
