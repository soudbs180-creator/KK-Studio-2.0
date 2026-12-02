export default function EmptyImageUploadSlot({
  onUpload,
  kind = "image",
  disabled = false,
  message,
}: {
  onUpload: () => void;
  kind?: "image" | "video" | "audio";
  disabled?: boolean;
  message?: string;
}) {
  const label = { image: "图片", video: "视频", audio: "音频" }[kind];
  return (
    <div className="canvas-empty-image-slot" data-pencil-node="mXIAx">
      <p role={message ? "status" : undefined}>
        {message || `拖入${label}，或点击下方上传`}
      </p>
      <button
        type="button"
        className="empty-image-upload"
        disabled={disabled}
        onClick={onUpload}
      >
        上传{label}
      </button>
    </div>
  );
}
