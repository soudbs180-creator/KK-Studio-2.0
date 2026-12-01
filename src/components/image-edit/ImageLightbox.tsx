import { useContext, useState } from "react";
import type { CapabilityAsset } from "../../../packages/creation-contracts/index.ts";
import { useAssetMediaSource } from "../../shared/useAssetMediaSource";
import type { CanvasCollectionItem } from "../../domain/canvasItems.ts";
import {
  CanvasImageCommandContext,
  CanvasImageNodeContext,
} from "../../runtime/canvasCommandRuntime.tsx";
import {
  ImageLightboxStage,
  InlineImageOperation,
  useAvailableImageHeight,
} from "../../features/image-edit/index.ts";
import ImageEditor from "./ImageEditor.tsx";
import MobileImageEditor from "./MobileImageEditor.tsx";
import { imageDownloadFilename } from "./imageDownloadFilename.ts";
function RelatedThumbnail({ item }: { item: CanvasCollectionItem }) {
  const { url } = useAssetMediaSource(item.preview ?? item.result?.src);
  return <img src={url} alt={item.title} />;
}
export default function ImageLightbox({
  source,
  onClose,
  title,
  compact = false,
}: {
  source: CanvasCollectionItem;
  onClose: () => void;
  title: string;
  compact?: boolean;
}) {
  const command = useContext(CanvasImageCommandContext),
    [id, setId] = useState(source.id),
    [editing, setEditing] = useState(false),
    [dimensions, setDimensions] = useState(""),
    [original, setOriginal] = useState<CapabilityAsset>(),
    [confirmDelete, setConfirmDelete] = useState(false);
  const items = command?.items ?? [source],
    current = items.find((item) => item.id === id) ?? source;
  const download = original?.assetId === current.assetId ? original : undefined;
  // Include source/sibling/descendant images from the same editing lineage.
  const relatedIds = new Set([source.id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const task of command?.tasks ?? []) {
      const resultIds = items
        .filter(
          (item) =>
            item.id.includes(`-${task.id}-result-`) ||
            item.id === task.resultItemId,
        )
        .map((item) => item.id);
      if (
        relatedIds.has(task.sourceItemId ?? "") ||
        resultIds.some((result) => relatedIds.has(result))
      ) {
        for (const candidate of [task.sourceItemId, ...resultIds])
          if (candidate && !relatedIds.has(candidate)) {
            relatedIds.add(candidate);
            changed = true;
          }
      }
    }
  }
  const references = new Set(
    items.flatMap((item) =>
      relatedIds.has(item.id)
        ? (item.imageEditContext?.referenceAssetIds ?? [])
        : [],
    ),
  );
  const allRelated = items.filter(
    (item) =>
      item.kind === "image" &&
      item.assetId &&
      (relatedIds.has(item.id) || references.has(item.assetId)),
  );
  const currentRelatedIndex = allRelated.findIndex(
    (item) => item.id === current.id,
  );
  const browseRelated = currentRelatedIndex >= 0 && allRelated.length > 1;
  const relatedStart = Math.max(
    0,
    Math.min(currentRelatedIndex - 2, allRelated.length - 6),
  );
  const related = allRelated.slice(relatedStart, relatedStart + 6);
  const height = useAvailableImageHeight();
  function select(next: string) {
    if (next === current.id) return;
    setId(next);
    setDimensions("");
    setOriginal(undefined);
    setConfirmDelete(false);
  }
  function switchImage(delta: number) {
    const next = browseRelated
      ? allRelated[currentRelatedIndex + delta]
      : undefined;
    if (next) select(next.id);
  }
  const task = command?.tasks.find(
    (task) =>
      task.resultItemId === current.id ||
      current.id.includes(`-${task.id}-result-`),
  );
  if (editing && compact)
    return (
      <MobileImageEditor
        source={current}
        onBack={() => setEditing(false)}
        onClose={onClose}
      />
    );
  return (
    <InlineImageOperation
      sourceId={source.id}
      style={height}
      title={editing ? "局部重绘" : `预览${title}`}
      onClose={() => (editing ? setEditing(false) : onClose())}
      onKeyDown={
        editing || !browseRelated
          ? undefined
          : (event) => {
              if (
                event.altKey ||
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey
              )
                return;
              if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                event.preventDefault();
                event.currentTarget.focus({ preventScroll: true });
                switchImage(event.key === "ArrowLeft" ? -1 : 1);
              }
            }
      }
      className={
        editing ? "image-edit-modal" : "demo-preview-modal image-lightbox-modal"
      }
    >
      <div
        style={height}
        className={editing ? "image-editor-host" : "image-lightbox"}
        data-pencil-node={editing ? undefined : "PTZpR"}
      >
        <CanvasImageNodeContext.Provider value={current}>
          {editing ? (
            <ImageEditor
              key={current.assetId}
              source={current}
              onClose={() => setEditing(false)}
              onUseResult={(next) => {
                select(next);
                setEditing(false);
              }}
            />
          ) : (
            <>
              <header>
                <h2>{current.title}</h2>
                <button
                  className="ui-button"
                  aria-label="关闭素材预览"
                  onClick={onClose}
                >
                  关闭
                </button>
              </header>
              <div className="image-lightbox-body">
                {browseRelated && (
                  <nav className="image-lightbox-strip" aria-label="相关图片">
                    {related.map((item) => (
                      <button
                        key={item.id}
                        aria-label={`查看${item.title}`}
                        aria-current={item.id === current.id}
                        onClick={() => select(item.id)}
                      >
                        <RelatedThumbnail item={item} />
                      </button>
                    ))}
                  </nav>
                )}
                <ImageLightboxStage
                  key={current.id}
                  source={current}
                  onDimensions={setDimensions}
                  onOriginalReady={setOriginal}
                  onSwitch={browseRelated ? switchImage : undefined}
                />
              </div>
              {browseRelated && (
                <nav
                  className="image-lightbox-navigation"
                  aria-label="图片浏览"
                  data-pencil-node="rEetx"
                >
                  <button
                    type="button"
                    className="ui-button"
                    aria-label="上一张图片"
                    aria-disabled={currentRelatedIndex === 0}
                    data-pencil-node="oMscA"
                    onClick={() => switchImage(-1)}
                  >
                    上一张
                  </button>
                  <span aria-live="polite" data-pencil-node="a3xRS">
                    {currentRelatedIndex + 1} / {allRelated.length}
                  </span>
                  <button
                    type="button"
                    className="ui-button"
                    aria-label="下一张图片"
                    aria-disabled={
                      currentRelatedIndex === allRelated.length - 1
                    }
                    data-pencil-node="mjYnh"
                    onClick={() => switchImage(1)}
                  >
                    下一张
                  </button>
                </nav>
              )}
              <footer>
                <div className="image-lightbox-info">
                  {current.model ?? "本地原件"} · {current.description}
                  {dimensions && ` · ${dimensions}`}
                </div>
                {download ? (
                  <a
                    className="ui-button"
                    download={imageDownloadFilename(
                      current.title,
                      download.mime,
                    )}
                    href={download.preview}
                  >
                    下载原图
                  </a>
                ) : (
                  <button className="ui-button" type="button" disabled>
                    下载原图
                  </button>
                )}
                {current.assetId && (
                  <button
                    className="ui-button"
                    aria-label={compact ? "图片编辑" : "重绘当前图片"}
                    data-kk-action="image-preview-edit"
                    onClick={() => setEditing(true)}
                  >
                    {compact ? "图片编辑" : "重绘"}
                  </button>
                )}
                {command?.regenerateTask && task && (
                  <button
                    className="ui-button"
                    onClick={() => {
                      command.regenerateTask?.(task.id);
                      onClose();
                    }}
                  >
                    再次生成
                  </button>
                )}
                {command?.deleteItem &&
                  (confirmDelete ? (
                    <>
                      <span>确定删除？</span>
                      <button
                        className="ui-button is-danger"
                        onClick={() => {
                          command.deleteItem?.(current.id);
                          onClose();
                        }}
                      >
                        确认删除
                      </button>
                      <button
                        className="ui-button"
                        onClick={() => setConfirmDelete(false)}
                      >
                        取消
                      </button>
                    </>
                  ) : (
                    <button
                      className="ui-button"
                      onClick={() => setConfirmDelete(true)}
                    >
                      删除
                    </button>
                  ))}
              </footer>
            </>
          )}
        </CanvasImageNodeContext.Provider>
      </div>
    </InlineImageOperation>
  );
}
