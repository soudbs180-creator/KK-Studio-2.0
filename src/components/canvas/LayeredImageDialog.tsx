import { useContext, useEffect, useState } from "react";
import type { CanvasCollectionItem } from "../../domain/canvasItems.ts";
import type { LayeredCanvasImage } from "../../domain/layeredSceneModel.ts";
import {
  CanvasImageCommandContext,
  loadStoredAsset,
} from "../../features/creation/index.ts";
import {
  decodeImage,
  ImageCapabilityDialog,
  InlineImageOperation,
} from "../../features/image-edit/index.ts";
import {
  imageLayerLabels,
  insertImageLayer,
  moveImageLayer,
  newLayeredCanvasImage,
  renderLayeredArtboard,
  serializeLayeredSceneGraph,
  updateImageLayer,
  type ImageLayerKind,
} from "../../features/canvas/index.ts";
import UiIcon from "../UiIcon.tsx";
import LayeredArtworkPreview from "./LayeredArtworkPreview.tsx";
import LayeredImageFields from "./LayeredImageFields.tsx";
import "../../styles/layered-image.css";

const editableKinds = ["EditableText", "Vector", "LogoProtection"] as const;

function download(url: string, name: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
}

export default function LayeredImageDialog({
  source,
  onClose,
}: {
  source: CanvasCollectionItem & { assetId: string };
  onClose: () => void;
}) {
  const command = useContext(CanvasImageCommandContext);
  const current = command?.items?.find((item) => item.id === source.id);
  const [initial, setInitial] = useState<LayeredCanvasImage>();
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const valid = current?.assetId === source.assetId;
  const document = valid ? (current.layeredImage ?? initial) : undefined;
  const layers = document?.artboard.layers ?? [];
  const layer = layers.find((entry) => entry.id === selected) ?? layers.at(-1);
  const index = layer ? layers.indexOf(layer) : -1;
  const disabled = Boolean(
    !command?.updateItem ||
    current?.canvasPresentation?.locked ||
    command?.disabledReason,
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadStoredAsset(source.assetId)
      .then(async (asset) => {
        if (!asset?.mime.startsWith("image/"))
          throw new Error("原图缺失，请重新导入。");
        const image = await decodeImage(asset.preview, controller.signal);
        if (!controller.signal.aborted)
          setInitial(
            newLayeredCanvasImage(asset.assetId, image.width, image.height),
          );
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setError(error instanceof Error ? error.message : "无法读取原图。");
      });
    return () => controller.abort();
  }, [source.assetId]);

  function update(change: () => LayeredCanvasImage) {
    if (!valid || disabled) return;
    try {
      const next = change();
      if (next !== document)
        command?.updateItem?.(source.id, {
          layeredImage: next,
          updatedAt: Date.now(),
        });
      setError("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "无法更新图层。");
    }
  }

  function add(kind: ImageLayerKind) {
    if (!document) return;
    const id = crypto.randomUUID();
    update(() => insertImageLayer(document, kind, id));
    setSelected(id);
  }

  async function exportLayered(format: "png" | "json") {
    if (!document || exporting) return;
    setExporting(true);
    setError("");
    try {
      await command?.flush?.();
      const name = source.title.replace(/[<>:"/\\|?*]/g, "-");
      if (format === "png") {
        const canvas = await renderLayeredArtboard(document.artboard);
        download(canvas.toDataURL("image/png"), name + "-图层.png");
      } else {
        const json = serializeLayeredSceneGraph({
          schemaVersion: 1,
          artboards: [document.artboard],
        });
        const url = URL.createObjectURL(
          new Blob([json], { type: "application/json" }),
        );
        download(url, name + "-图层.json");
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "图层导出失败。");
    } finally {
      setExporting(false);
    }
  }

  return (
    <InlineImageOperation
      sourceId={source.id}
      title="图层"
      className="layered-image-dialog"
      onClose={onClose}
    >
      <header data-pencil-node="bXveh">
        <h2>图层</h2>
        <button
          className="kk-button kk-button--tertiary"
          aria-label="关闭"
          onClick={onClose}
        >
          <UiIcon name="close" size={16} />
        </button>
      </header>
      <div className="layered-image-body">
        {!valid && <p role="alert">原图已更换，请重新打开图层。</p>}
        {valid && !document && !error && <p role="status">正在读取原图。</p>}
        {document && (
          <>
            <label className="image-layer-search">
              <UiIcon name="search" size={16} />
              <input
                aria-label="搜索图层"
                placeholder="搜索图层"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <ul className="image-layer-list">
              {[...layers]
                .reverse()
                .filter((entry) =>
                  (
                    imageLayerLabels[entry.kind] +
                    (entry.kind === "EditableText" ? entry.text : "")
                  )
                    .toLocaleLowerCase()
                    .includes(query.trim().toLocaleLowerCase()),
                )
                .map((entry) => (
                  <li key={entry.id}>
                    <button
                      className="kk-button kk-button--secondary"
                      aria-pressed={entry.id === layer?.id}
                      onClick={() => setSelected(entry.id)}
                    >
                      {imageLayerLabels[entry.kind]}
                      {entry.locked && (
                        <small>
                          {entry.kind === "Background"
                            ? "固定底层 · 已锁定"
                            : "已锁定"}
                        </small>
                      )}
                    </button>
                  </li>
                ))}
            </ul>
            <fieldset className="image-layer-actions" disabled={disabled}>
              <legend>添加图层</legend>
              {editableKinds.map((kind) => (
                <button
                  key={kind}
                  className="kk-button kk-button--secondary"
                  onClick={() => add(kind)}
                >
                  添加{imageLayerLabels[kind]}
                </button>
              ))}
            </fieldset>
            {layer && (
              <>
                <fieldset
                  className="image-layer-actions"
                  disabled={disabled || layer.locked}
                >
                  <legend>图层排序</legend>
                  <button
                    className="kk-button kk-button--secondary"
                    disabled={!layers[index + 1] || layers[index + 1].locked}
                    onClick={() =>
                      update(() => moveImageLayer(document, layer.id, 1))
                    }
                  >
                    上移
                  </button>
                  <button
                    className="kk-button kk-button--secondary"
                    disabled={!layers[index - 1] || layers[index - 1].locked}
                    onClick={() =>
                      update(() => moveImageLayer(document, layer.id, -1))
                    }
                  >
                    下移
                  </button>
                </fieldset>
                <fieldset disabled={disabled} className="image-layer-fieldset">
                  <LayeredImageFields
                    layer={layer}
                    onChange={(next) =>
                      update(() => updateImageLayer(document, next))
                    }
                  />
                </fieldset>
              </>
            )}
          </>
        )}
        {document && <LayeredArtworkPreview artboard={document.artboard} />}
        {error && <p role="alert">{error}</p>}
      </div>
      <footer className="image-layer-actions">
        <button
          className="kk-button kk-button--secondary"
          disabled={!document || exporting}
          onClick={() => void exportLayered("json")}
        >
          导出图层 JSON
        </button>
        <button
          className="kk-button kk-button--secondary"
          disabled={!document || exporting}
          onClick={() => void exportLayered("png")}
        >
          导出 PNG
        </button>
        <button
          className="kk-button kk-button--primary"
          disabled={!document || disabled}
          onClick={() => setSplitOpen(true)}
        >
          图片拆分
        </button>
      </footer>
      {splitOpen && valid && (
        <ImageCapabilityDialog
          source={current}
          capabilityId="image.layer-split"
          layeredArtboard
          onClose={() => setSplitOpen(false)}
        />
      )}
    </InlineImageOperation>
  );
}
