import { useContext, useState } from "react";
import type { CapabilityAsset } from "../../../packages/creation-contracts/index.ts";
import type { CanvasCollectionItem } from "../../domain/canvasItems";
import {
  ImageCapabilityDialog,
  ImageLightboxStage,
} from "../../features/image-edit/index.ts";
import { CanvasImageCommandContext } from "../../runtime/canvasCommandRuntime.tsx";
import { useAssetMediaSource } from "../../shared/useAssetMediaSource";
import Modal from "../../shared/ui/Dialog.tsx";
import UiIcon from "../UiIcon";
import ImageEditor from "./ImageEditor";
import { imageDownloadFilename } from "./imageDownloadFilename.ts";
import type { EditorMode } from "./ImageEditorHeader";
import {
  imageEditorOutputs,
  ImageEditorResultPreview,
} from "./ImageEditorResults";
import "../../styles/mobile-image-editor.css";

const tools = [
  { key: "crop", title: "裁剪", detail: "本地处理", pencil: "R7iaD" },
  { key: "redraw", title: "局部重绘", detail: "需可用模型", pencil: "ntBlX" },
  { key: "upscale", title: "高清增强", detail: "需可用模型", pencil: "wLOIW" },
  {
    key: "image.layer-split",
    title: "图片拆分",
    detail: "需分层模型",
    pencil: "o5Ou00",
  },
  {
    key: "image.outpaint",
    title: "扩图",
    detail: "需可用模型",
    pencil: "I7buu",
  },
  { key: "compare", title: "前后对比", detail: "需生成结果", pencil: "m95opv" },
] as const;

type Screen = "tools" | "copy" | "original" | (typeof tools)[number]["key"];

function isEditorMode(screen: Screen): screen is EditorMode {
  return screen === "crop" || screen === "redraw" || screen === "upscale";
}

function isCapability(screen: Screen) {
  return screen === "image.outpaint" || screen === "image.layer-split";
}

export default function MobileImageEditor({
  source,
  onBack,
  onClose,
}: {
  source: CanvasCollectionItem;
  onBack: () => void;
  onClose: () => void;
}) {
  const command = useContext(CanvasImageCommandContext);
  const [screen, setScreen] = useState<Screen>("tools");
  const [dimensions, setDimensions] = useState("");
  const [previewAsset, setPreviewAsset] = useState<CapabilityAsset>();
  const [comparing, setComparing] = useState(true);
  const { url, error } = useAssetMediaSource(
    source.assetId ? "kk-asset:" + source.assetId : source.preview,
  );
  const latest = imageEditorOutputs(
    source,
    "all",
    command?.tasks ?? [],
    command?.items ?? [],
  ).images.at(-1);
  const showTools = () => setScreen("tools");
  const back = screen === "tools" ? onBack : showTools;
  const preview = screen === "original" ? source : (latest ?? source);
  const activeAsset =
    previewAsset?.assetId === preview.assetId ? previewAsset : undefined;
  const title =
    screen === "copy"
      ? "副本预览"
      : screen === "original"
        ? "查看原图"
        : "图片编辑";

  const editor = (
    <Modal
      title={title}
      onClose={back}
      className="mobile-image-editor"
      closeOnBackdropClick={false}
    >
      {screen === "tools" && (
        <div className="mobile-image-editor-page" data-pencil-node="YRto8">
          <header
            className="mobile-image-editor-header"
            data-pencil-node="DVARZ"
          >
            <button
              type="button"
              aria-label="返回图片预览"
              data-kk-action="image-edit-mobile-back"
              onClick={onBack}
            >
              <UiIcon name="arrow-left" size={24} />
            </button>
            <button
              type="button"
              aria-label="查看原图"
              data-pencil-node="H57ktd"
              data-kk-action="image-edit-mobile-original"
              onClick={() => setScreen("original")}
            >
              <UiIcon name="ellipsis" size={24} />
            </button>
          </header>
          <h2>图片编辑</h2>
          <div className="mobile-image-editor-body">
            <figure
              className="mobile-image-editor-original"
              data-pencil-node="UzNAw"
            >
              <div className="mobile-image-editor-cover">
                {url ? (
                  <img
                    src={url}
                    alt="原图"
                    onLoad={({ currentTarget }) => {
                      setDimensions(
                        currentTarget.naturalWidth +
                          " × " +
                          currentTarget.naturalHeight,
                      );
                    }}
                  />
                ) : (
                  <p role="status">{error || "正在读取原图…"}</p>
                )}
              </div>
              <figcaption>
                <strong>原图</strong>
                <span>{dimensions}</span>
              </figcaption>
            </figure>
            <div
              className="mobile-image-editor-tools"
              role="group"
              aria-label="手机编辑工具"
              data-pencil-node="ucjWp"
            >
              {tools.map(({ key, title: label, detail, pencil }) => (
                <button
                  type="button"
                  key={key}
                  disabled={key === "compare" ? !latest : !url}
                  data-pencil-node={pencil}
                  data-kk-action={`image-edit-mobile-${key}`}
                  onClick={() => {
                    setComparing(true);
                    setScreen(key);
                  }}
                >
                  <span>
                    <strong>{label}</strong>
                    <small>{detail}</small>
                  </span>
                  <UiIcon name="chevron-right" size={24} />
                </button>
              ))}
            </div>
            <p className="mobile-image-editor-note">
              连接服务后启用模型工具，原图始终保留。
            </p>
          </div>
          <footer className="mobile-image-editor-footer">
            <button
              type="button"
              className="kk-button kk-button--primary"
              disabled={!url}
              data-pencil-node="QWZOd"
              data-kk-action="image-edit-mobile-preview-copy"
              onClick={() => setScreen("copy")}
            >
              预览并另存为副本
            </button>
          </footer>
        </div>
      )}
      {isEditorMode(screen) && (
        <ImageEditor source={source} initialMode={screen} onClose={showTools} />
      )}
      {isCapability(screen) && (
        <section className="mobile-image-editor-detail">
          <button type="button" className="ui-button" onClick={showTools}>
            返回图片编辑
          </button>
          <ImageCapabilityDialog
            source={source}
            capabilityId={screen}
            embedded
            onClose={showTools}
          />
        </section>
      )}
      {screen === "compare" && latest && (
        <ImageEditorResultPreview
          source={source}
          result={latest}
          comparing={comparing}
          onCompare={() => setComparing(!comparing)}
          onBack={showTools}
        />
      )}
      {(screen === "copy" || screen === "original") && (
        <section className="mobile-image-editor-detail">
          <h2>{title}</h2>
          <ImageLightboxStage
            key={preview.assetId}
            source={preview}
            onOriginalReady={setPreviewAsset}
            controlsBelow
          />
          <div className="mobile-image-editor-detail-actions">
            <button type="button" className="ui-button" onClick={showTools}>
              返回图片编辑
            </button>
            {activeAsset && (
              <a
                className="kk-button kk-button--primary"
                href={activeAsset.preview}
                download={imageDownloadFilename(
                  preview.title,
                  activeAsset.mime,
                  screen === "copy",
                )}
                data-kk-action="image-edit-mobile-save-copy"
              >
                {screen === "copy" ? "下载副本" : "下载原图"}
              </a>
            )}
          </div>
        </section>
      )}
    </Modal>
  );
  if (!command?.configure) return editor;
  return (
    <CanvasImageCommandContext.Provider
      value={{
        ...command,
        configure: () => {
          onClose();
          command.configure?.();
        },
      }}
    >
      {editor}
    </CanvasImageCommandContext.Provider>
  );
}
