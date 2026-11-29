import { useEffect, useRef, useState } from "react";
import type { LayeredArtboard } from "../../domain/layeredSceneModel.ts";
import { renderLayeredArtboard } from "../../features/canvas/index.ts";

export default function LayeredArtworkPreview({
  artboard,
  embedded = false,
}: {
  artboard?: LayeredArtboard;
  embedded?: boolean;
}) {
  const output = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!artboard) return;
    const controller = new AbortController();
    setError("");
    void renderLayeredArtboard(artboard, {
      maxSide: 768,
      signal: controller.signal,
    })
      .then((rendered) => {
        const canvas = output.current;
        if (!canvas || controller.signal.aborted) return;
        canvas.width = rendered.width;
        canvas.height = rendered.height;
        canvas.getContext("2d")?.drawImage(rendered, 0, 0);
        setReady(true);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) {
          setReady(false);
          setError(
            failure instanceof Error ? failure.message : "无法渲染图层。",
          );
        }
      });
    return () => controller.abort();
  }, [artboard]);
  if (!artboard) return null;
  return (
    <>
      <canvas
        ref={output}
        className={
          embedded
            ? "layered-artwork-preview is-embedded"
            : "layered-artwork-preview"
        }
        aria-label="合成预览"
        hidden={!ready || Boolean(error)}
      />
      {error && !embedded && <p role="alert">{error}</p>}
    </>
  );
}
