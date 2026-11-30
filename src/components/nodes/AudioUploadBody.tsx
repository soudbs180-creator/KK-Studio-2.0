import { useEffect, useRef, useState } from "react";
import type { CanvasCollectionItem } from "../../domain/canvasItems";
import EmptyImageUploadSlot from "./EmptyImageUploadSlot";
import { readReferenceMedia } from "./referenceUpload";

export default function AudioUploadBody({
  item,
  onChange,
}: {
  item: CanvasCollectionItem;
  onChange: (patch: Partial<CanvasCollectionItem>) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const version = useRef(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(
    () => () => {
      version.current += 1;
    },
    [],
  );
  async function upload(file?: File) {
    if (!file || busy) return;
    if (!["audio/mpeg", "audio/wav", "audio/ogg"].includes(file.type)) {
      setMessage("请选择 MP3、WAV 或 OGG 音频。");
      return;
    }
    const current = ++version.current;
    setBusy(true);
    setMessage("正在读取并归档本地音频…");
    try {
      const [asset] = await readReferenceMedia([file]);
      if (version.current !== current) return;
      onChange({
        title: file.name,
        assetId: asset.assetId,
        result: {
          id: item.id,
          kind: "audio",
          title: file.name,
          src: `kk-asset:${asset.assetId}`,
          source: "local",
          description: "本地音频原件",
        },
      });
      setMessage("");
    } catch (error) {
      if (version.current === current)
        setMessage(
          error instanceof Error ? error.message : "音频归档失败，请重试。",
        );
    } finally {
      if (version.current === current) setBusy(false);
    }
  }
  return (
    <div
      className="canvas-card-body"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void upload(event.dataTransfer.files[0]);
      }}
    >
      <input
        ref={input}
        hidden
        type="file"
        accept="audio/mpeg,audio/wav,audio/ogg"
        onChange={(event) => {
          void upload(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <EmptyImageUploadSlot
        kind="audio"
        disabled={busy}
        message={message}
        onUpload={() => input.current?.click()}
      />
    </div>
  );
}
