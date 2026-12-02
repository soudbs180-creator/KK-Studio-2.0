import {
  useContext,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import type { CanvasCollectionItem } from "../../domain/canvasItems";
import { effectiveTags } from "../../domain/collectionTags";
import { CanvasImageCommandContext } from "../../features/creation/index.ts";
import ImageSelectionToolbar from "./ImageSelectionToolbar";
import CanvasCardMenu, { type CanvasCardMenuAction } from "./CanvasCardMenu";
import TagEditor from "../TagEditor";
import UiIcon from "../UiIcon";
import CanvasAgentAction from "./CanvasAgentAction";

/** Pen lvNhX / KALHg / VSXbD: media-specific controls, one screen-sized shell. */
export default function CanvasCollectionToolbar({
  item,
  anchor,
  selected,
  hasContent,
  liked,
  onLike,
  onDelete,
  children,
}: {
  item: CanvasCollectionItem;
  anchor: RefObject<HTMLElement>;
  selected: boolean;
  hasContent: boolean;
  liked: boolean;
  onLike: () => void;
  onDelete: () => void;
  children?: ReactNode;
}) {
  const command = useContext(CanvasImageCommandContext);
  const more = useRef<HTMLButtonElement>(null);
  const [point, setPoint] = useState<{ x: number; y: number }>();
  const [tags, setTags] = useState(false);
  const [feedback, setFeedback] = useState("");
  const visible = selected && hasContent;
  if (item.plugin) {
    return (
      <ImageSelectionToolbar
        anchor={anchor}
        selected={visible}
        title={item.title}
        label={`卡片操作：${item.title}`}
      >
        {children}
        <button
          type="button"
          className="kk-button kk-button--tertiary like-action"
          aria-pressed={liked}
          aria-label={liked ? `取消喜欢${item.title}` : `喜欢${item.title}`}
          onClick={onLike}
        >
          <UiIcon name="favorite" size={12} />
          {liked ? "已喜欢" : "喜欢"}
        </button>
        {command?.updateItemTags && (
          <TagEditor
            floating
            tags={effectiveTags(item.tags, liked)}
            customTags={command.customTags}
            onCreateTag={command.createTag}
            onChange={(tags) => command.updateItemTags?.(item.id, tags)}
          />
        )}
        <button
          type="button"
          className="kk-button kk-button--danger"
          aria-label={`删除${item.title}`}
          title="移除画布卡片，归档原件保留"
          onClick={onDelete}
        >
          <UiIcon name="delete" size={12} />
          删除
        </button>
      </ImageSelectionToolbar>
    );
  }
  if (item.kind === "image" || item.comfyWorkflow) return null;
  const isText = item.kind === "text",
    isVideo = item.kind === "video";
  const unsupported = (label: string) =>
    `当前未接入${label}能力，原素材保持不变。`;
  const tools = isVideo
    ? [
        "剪辑",
        "截帧",
        "音频分离",
        "高清超分",
        "补帧",
        "字幕生成",
        "字幕消除",
        "调色",
        "水印",
      ]
    : ["剪辑", "人声分离"];
  const actions: CanvasCardMenuAction[] = [
    ...tools.map((label) => ({
      label,
      icon: "video" as const,
      disabledReason: unsupported(label),
      onSelect: () => undefined,
    })),
    { label: liked ? "取消喜欢" : "喜欢", icon: "favorite", onSelect: onLike },
    ...(command?.updateItemTags
      ? [
          {
            label: "编辑标签",
            icon: "tag" as const,
            onSelect: () => setTags(true),
          },
        ]
      : []),
  ];
  const agentButton = (
    <CanvasAgentAction
      id={item.id}
      kind={item.kind}
      pencilNode={isVideo ? "Bb6Yi" : isText ? "iJnYn" : "B19Wk"}
    />
  );
  function moreMenu(event: MouseEvent<HTMLButtonElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    setPoint(point ? undefined : { x: box.right, y: box.bottom });
  }
  return (
    <>
      <ImageSelectionToolbar
        anchor={anchor}
        selected={visible}
        title={item.title}
        label={`${isText ? "文本" : isVideo ? "视频" : "音频"}操作：${item.title}`}
        pencilNode={isText ? "VSXbD" : isVideo ? "lvNhX" : "KALHg"}
      >
        {isText ? (
          <>
            <button
              type="button"
              className="kk-button"
              data-pencil-node="k3c4BD"
              onClick={() =>
                anchor.current
                  ?.querySelector<HTMLTextAreaElement>(".canvas-card-text")
                  ?.focus()
              }
            >
              编辑文本
            </button>
            <button
              type="button"
              className="kk-button"
              data-pencil-node="gcPpJ"
              title={feedback || "复制文本"}
              onClick={() => {
                void navigator.clipboard
                  .writeText(item.result?.text ?? item.prompt ?? "")
                  .then(
                    () => setFeedback("已复制文本。"),
                    () => setFeedback("复制失败，请选中文本后复制。"),
                  );
              }}
            >
              复制文本
            </button>
            {agentButton}
          </>
        ) : (
          <>
            <button
              type="button"
              className="kk-button"
              data-pencil-node={isVideo ? "b7Wi2Z" : "yyzEN"}
              disabled
              title={unsupported("剪辑")}
            >
              {isVideo && <UiIcon name="scissors" size={16} />}剪辑
            </button>
            {isVideo && (
              <button
                type="button"
                className="kk-button"
                data-pencil-node="BcQwO"
                disabled
                title={unsupported("截帧")}
              >
                <UiIcon name="image" size={16} />
                截帧
              </button>
            )}
            <button
              type="button"
              className="kk-button"
              data-pencil-node={isVideo ? "leiks" : "t844Im"}
              disabled
              title={unsupported(isVideo ? "音频分离" : "人声分离")}
            >
              {isVideo && <UiIcon name="audio-lines" size={16} />}
              {isVideo ? "音频分离" : "人声分离"}
            </button>
            {!isVideo && (
              <button
                type="button"
                className="kk-button"
                data-pencil-node="zHJXU"
                disabled
                title="当前音频已在本地归档。"
              >
                存为资产
              </button>
            )}
            {agentButton}
            {isVideo && (
              <button
                type="button"
                className="kk-button media-toolbar-icon"
                data-pencil-node="jhIsy"
                aria-label="播放预览"
                onClick={() => {
                  const video = anchor.current?.querySelector("video");
                  if (video?.paused)
                    void video
                      .play()
                      .catch(() => setFeedback("播放失败，请检查视频原件。"));
                  else video?.pause();
                }}
              >
                <UiIcon name="play" size={16} />
              </button>
            )}
            <button
              ref={more}
              type="button"
              className="kk-button media-toolbar-icon"
              data-pencil-node={isVideo ? "GHmnn" : "bJUiU"}
              aria-label={isVideo ? "视频更多操作" : "音频更多操作"}
              aria-haspopup="menu"
              aria-expanded={visible && Boolean(point)}
              onClick={moreMenu}
            >
              <UiIcon name="ellipsis" size={16} />
            </button>
          </>
        )}
      </ImageSelectionToolbar>
      {visible && point && (
        <CanvasCardMenu
          title={item.title}
          point={point}
          trigger={more}
          pencilNode={isVideo ? "TvV8I" : "eIBMj"}
          onClose={() => setPoint(undefined)}
          actions={actions}
          onDelete={onDelete}
        />
      )}
      {visible && tags && command?.updateItemTags && (
        <TagEditor
          floating
          externalTrigger={{ anchor: more, onClose: () => setTags(false) }}
          tags={effectiveTags(item.tags, liked)}
          customTags={command.customTags}
          onCreateTag={command.createTag}
          onChange={(next) => command.updateItemTags?.(item.id, next)}
        />
      )}
    </>
  );
}
