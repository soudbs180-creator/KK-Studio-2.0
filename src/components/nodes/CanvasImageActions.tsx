import { useContext, useRef, useState, type RefObject } from "react";
import { CanvasImageCommandContext } from "../../features/creation/index.ts";
import { effectiveTags } from "../../domain/collectionTags";
import TagEditor from "../TagEditor";
import type {
  CanvasCollectionItem,
  CanvasReference,
} from "../../domain/canvasItems";
import CompareImageButton from "../compare/CompareImageButton.tsx";
import UiIcon from "../UiIcon";
import CanvasCardMenu, {
  type CanvasCardMenuAction,
} from "../canvas/CanvasCardMenu.tsx";
import ImageSelectionToolbar from "../canvas/ImageSelectionToolbar";
import ImageRedrawDialog from "./ImageRedrawDialog";
import ReversePromptDialog from "./ReversePromptDialog";
import type { EditorMode } from "../image-edit/ImageEditorHeader.tsx";
import LayeredImageDialog from "../canvas/LayeredImageDialog.tsx";
import {
  GridSplitDialog,
  ImageCapabilityDialog,
} from "../../features/image-edit/index.ts";

type CardAction =
  | EditorMode
  | "layers"
  | "tags"
  | "grid"
  | "reverse-prompt"
  | "image.outpaint"
  | "image.layer-split";

export default function CanvasImageActions({
  item,
  anchor,
  selected,
  hasContent,
  onPreview,
  liked,
  onLike,
  onDelete,
  onApplyPrompt,
  references,
}: {
  item: CanvasCollectionItem;
  anchor: RefObject<HTMLElement>;
  selected: boolean;
  hasContent: boolean;
  onPreview: () => void;
  liked?: boolean;
  onLike?: () => void;
  onDelete?: () => void;
  onApplyPrompt?: (prompt: string) => void;
  references?: CanvasReference[];
}) {
  const [action, setAction] = useState<CardAction>();
  const [menuPoint, setMenuPoint] = useState<{ x: number; y: number }>();
  const moreTrigger = useRef<HTMLButtonElement>(null);
  const command = useContext(CanvasImageCommandContext);
  const showToolbar = selected && hasContent;
  const showMenu = showToolbar && Boolean(menuPoint);
  const unavailableResult =
    item.generationIndex !== undefined && !item.result
      ? "此结果卡片尚无可用图片，请在任务记录查看进度或核对状态。"
      : undefined;
  const previewReason =
    unavailableResult ??
    (item.preview || item.assetId || item.result
      ? undefined
      : "请先上传图片或生成结果再预览。");
  const editReason =
    unavailableResult ?? (item.assetId ? undefined : "请先导入归档原件。");
  const reference =
    !item.result && (item.referenceOnly || item.referenceSlot === "主体");
  const closeAction = () => setAction(undefined);
  const menuActions: CanvasCardMenuAction[] = [
    {
      label: "高清增强",
      icon: "image-upscale",
      pencilNode: "elWK6",
      disabledReason: editReason,
      onSelect: () => setAction("upscale"),
    },
    {
      label: "扩图",
      icon: "expand",
      pencilNode: "ZNdto",
      disabledReason: editReason,
      onSelect: () => setAction("image.outpaint"),
    },
    {
      label: "图层编辑",
      icon: "layers",
      pencilNode: "vWPdw",
      disabledReason:
        editReason ?? (command ? undefined : "当前画布未提供图层编辑。"),
      onSelect: () => setAction("layers"),
    },
    {
      label: "图层拆分",
      icon: "layers-split",
      pencilNode: "mBRCs",
      disabledReason: editReason,
      onSelect: () => setAction("image.layer-split"),
    },
  ];
  if (command?.updateItemTags) {
    menuActions.push({
      label: "编辑标签",
      icon: "tag",
      pencilNode: "I5BYH",
      onSelect: () => setAction("tags"),
    });
  }
  menuActions.push(
    {
      label: "反推提示词",
      icon: "sparkles",
      pencilNode: "KZjuE",
      onSelect: () => setAction("reverse-prompt"),
    },
    {
      label: "宫格切片",
      icon: "grid-2x2",
      pencilNode: "E6Xucl",
      disabledReason: editReason,
      onSelect: () => setAction("grid"),
    },
  );

  return (
    <>
      <ImageSelectionToolbar
        anchor={anchor}
        selected={showToolbar}
        title={item.title}
        pencilNode="Hmgum"
      >
        <button
          type="button"
          className="kk-button kk-button--tertiary"
          data-pencil-node="P7nmVR"
          aria-label={reference ? "放大查看参考图片" : `预览${item.title}`}
          disabled={Boolean(previewReason)}
          title={previewReason ?? "预览"}
          aria-description={previewReason}
          onClick={onPreview}
        >
          <UiIcon name="preview" size={12} />
          预览
        </button>
        <button
          type="button"
          className="kk-button kk-button--tertiary"
          data-pencil-node="KRXNa"
          aria-description={editReason}
          disabled={Boolean(editReason)}
          title={editReason ?? "裁切"}
          onClick={() => setAction("crop")}
        >
          <UiIcon name="crop" size={12} />
          裁切
        </button>
        <button
          type="button"
          className="kk-button kk-button--tertiary"
          data-pencil-node="w7qm0f"
          aria-description={editReason}
          disabled={Boolean(editReason)}
          title={editReason ?? "局部重绘"}
          onClick={() => setAction("redraw")}
        >
          <UiIcon name="brush" size={12} />
          局部重绘
        </button>
        <CompareImageButton
          item={item}
          className="kk-button kk-button--tertiary"
        />
        {onLike && (
          <button
            type="button"
            className="kk-button kk-button--tertiary like-action"
            data-pencil-node="IUEJU"
            aria-label={liked ? `取消喜欢${item.title}` : `喜欢${item.title}`}
            aria-pressed={liked}
            title={liked ? "已喜欢" : "喜欢"}
            onClick={onLike}
          >
            <UiIcon name="favorite" size={12} />
            {liked ? "已喜欢" : "喜欢"}
          </button>
        )}
        <button
          ref={moreTrigger}
          type="button"
          className="kk-button kk-button--tertiary image-selection-more"
          data-pencil-node="A1f7Sk"
          aria-label="图片更多操作"
          title="更多操作"
          aria-haspopup="menu"
          aria-expanded={showMenu}
          onClick={(event) => {
            const trigger = event.currentTarget.getBoundingClientRect();
            closeAction();
            setMenuPoint(
              showMenu ? undefined : { x: trigger.right, y: trigger.bottom },
            );
          }}
        >
          <UiIcon name="ellipsis-vertical" size={12} />
        </button>
      </ImageSelectionToolbar>
      {showMenu && menuPoint && (
        <CanvasCardMenu
          title={item.title}
          point={menuPoint}
          trigger={moreTrigger}
          onClose={() => setMenuPoint(undefined)}
          actions={menuActions}
          onDelete={onDelete}
        />
      )}
      {action === "tags" && showToolbar && command?.updateItemTags && (
        <TagEditor
          floating
          externalTrigger={{ anchor: moreTrigger, onClose: closeAction }}
          tags={effectiveTags(
            item.tags,
            command.favoriteIds?.has(item.id) ?? false,
          )}
          customTags={command.customTags}
          onCreateTag={command.createTag}
          onChange={(tags) => command.updateItemTags?.(item.id, tags)}
        />
      )}
      {action === "layers" && item.assetId && (
        <LayeredImageDialog
          key={`${item.id}:${item.assetId}`}
          source={{ ...item, assetId: item.assetId }}
          onClose={closeAction}
        />
      )}
      {(action === "crop" || action === "redraw" || action === "upscale") && (
        <ImageRedrawDialog
          initialMode={action}
          references={references}
          onClose={closeAction}
        />
      )}
      {action === "grid" && item.assetId && (
        <GridSplitDialog
          key={item.assetId}
          source={item}
          onClose={closeAction}
        />
      )}
      {action === "reverse-prompt" && (
        <ReversePromptDialog
          key={`${item.id}:${item.assetId ?? "unarchived"}`}
          item={item}
          onApply={onApplyPrompt}
          onClose={closeAction}
        />
      )}
      {(action === "image.outpaint" || action === "image.layer-split") && (
        <ImageCapabilityDialog
          source={item}
          capabilityId={action}
          onClose={closeAction}
        />
      )}
    </>
  );
}
