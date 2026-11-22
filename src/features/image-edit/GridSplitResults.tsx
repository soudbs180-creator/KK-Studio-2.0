export function encodeSlice(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("无法生成 PNG，请重试。")),
      "image/png",
    ),
  );
}

export function GridSplitResults({
  title,
  cropOnly = false,
  results,
  onAdjust,
  onClose,
}: {
  title: string;
  cropOnly?: boolean;
  results: { index: number; url: string }[];
  onAdjust: () => void;
  onClose: () => void;
}) {
  const filename = title.replace(/\.[^.]+$/, "").trim() || "切片";
  return (
    <>
      <p role="status">
        {cropOnly
          ? "裁切完成，原图保留。"
          : `已切出 ${results.length} 张，原图保留。`}
      </p>
      <div className="manual-grid-results">
        {results.map(({ index, url }) => (
          <div key={index}>
            <img src={url} alt={cropOnly ? "裁切结果" : `切片 #${index}`} />
            <a
              className="kk-button kk-button--secondary"
              href={url}
              download={`${filename}-${index}.png`}
            >
              {cropOnly ? "下载裁切图" : `下载 #${index}`}
            </a>
          </div>
        ))}
      </div>
      <footer>
        <button
          type="button"
          className="kk-button kk-button--secondary"
          onClick={onAdjust}
        >
          返回调整
        </button>
        <button
          type="button"
          className="kk-button kk-button--primary"
          onClick={onClose}
        >
          完成
        </button>
      </footer>
    </>
  );
}
