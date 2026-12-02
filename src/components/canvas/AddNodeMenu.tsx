import {
  handleAddNodeMenuKey,
  useAddNodeMenuPosition,
} from "./useAddNodeMenuPosition";
import { supportsComfyDevice } from "../../features/comfyui/index.ts";
import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDismissible } from "../useDismissible";
import {
  IMAGE_COMPARE_NODE,
  type CanvasNodeKind,
} from "../../domain/canvasItems";
import type { AddMenuState } from "./useCanvasAddMenu";
import { useAddNodeMenuPlugins } from "./useAddNodeMenuPlugins.ts";
import UiIcon, { type UiIconName } from "../UiIcon";
import "../../styles/node-menu.css";
type Choice = {
  label: string;
  icon: UiIconName;
  description: string;
  activate?: () => void;
  group?: "tools" | "plugins";
  dividerBefore?: boolean;
  pluginIcon?: ReactNode;
  pencilNode?: string;
};

export default function AddNodeMenu(props: {
  menu: AddMenuState;
  onChoose: (kind: CanvasNodeKind) => void;
  onChoosePlugin?: (type: string) => void;
  onChooseWorkflow?: () => void;
  onOpenStoryboard?: () => void;
  onOpenRecords?: () => void;
  onOpenDirector?: () => void;
  onOpenBlueprint?: () => void;
  onDismiss: (restoreFocus?: boolean) => void;
}) {
  const {
    menu,
    onChoose,
    onChoosePlugin,
    onChooseWorkflow,
    onOpenStoryboard,
    onOpenRecords,
    onOpenDirector,
    onOpenBlueprint,
    onDismiss,
  } = props;
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef(menu.trigger);
  trigger.current = menu.trigger;
  useDismissible(
    true,
    ref,
    () => onDismiss(),
    menu.atPoint ? undefined : trigger,
  );
  const plugins = useAddNodeMenuPlugins(onChoosePlugin);
  const [group, setGroup] = useState<"main" | "tools" | "plugins">("main");
  const position = useAddNodeMenuPosition(ref, menu, group, onDismiss);
  const tools: Choice[] = [
    ...(!menu.parentId && onOpenRecords
      ? [
          {
            label: "文档与组合",
            icon: "file-text" as const,
            description: "编辑文档和组合版本",
            activate: onOpenRecords,
          },
        ]
      : []),
    {
      label: "漫剧分镜工作流",
      icon: "video",
      description: "安排镜头与分镜",
      activate: onOpenStoryboard,
    },
    {
      label: "架构蓝图映射",
      icon: "workflow",
      description: "查看和编辑架构蓝图",
      activate: onOpenBlueprint,
    },
  ];
  const choices: Choice[] =
    group === "tools"
      ? tools
      : group === "plugins"
        ? plugins
        : [
            {
              label: "文本",
              icon: "type",
              description: "脚本、广告词、品牌文案",
              activate: () => onChoose("text"),
            },
            {
              label: "表格",
              icon: "table-2",
              description: "组织结构化内容；当前未接入",
            },
            {
              label: "图片",
              icon: "image",
              description: "图片素材与图像创作",
              activate: () => onChoose("image"),
            },
            {
              label: "视频",
              icon: "video",
              description: "视频素材与视频创作",
              activate: () => onChoose("video"),
            },
            {
              label: "音频",
              icon: "audio-lines",
              description: "音效、配音、音乐",
              activate: () => onChoose("audio"),
            },
            ...(!menu.parentId
              ? [
                  {
                    label: "上传文件",
                    icon: "upload" as const,
                    description: "选择 PDF、TXT、MD、CSV 文件",
                    pencilNode: "qlBDZ",
                    activate: () => onChoose("file"),
                  },
                ]
              : []),
            {
              label: "3D 导演镜头台",
              icon: "boxes",
              description: "布置三维场景并调整机位",
              dividerBefore: true,
              activate: onOpenDirector,
            },
            {
              label: "图片对比",
              icon: "image-compare",
              description: "连接 A 原图与 B 结果",
              activate: onChoosePlugin
                ? () => onChoosePlugin(IMAGE_COMPARE_NODE)
                : undefined,
            },
            {
              label: "视频剪辑",
              icon: "video-edit",
              description: "剪辑视频素材；当前未接入",
            },
            ...(supportsComfyDevice()
              ? [
                  {
                    label: "ComfyUI 工作流",
                    icon: "workflow" as const,
                    description: onChooseWorkflow
                      ? "在电脑上创建本地节点工作流"
                      : "请在桌面版连接本地工作流",
                    activate: onChooseWorkflow,
                  },
                ]
              : []),
            {
              label: "插件",
              icon: "puzzle",
              description: "需启用节点插件",
              dividerBefore: true,
              group: plugins.length ? "plugins" : undefined,
            },
          ];
  return createPortal(
    <div
      ref={ref}
      className="add-node-menu"
      data-pencil-node="AJPbt"
      data-toolbar-anchored={!menu.atPoint && !menu.parentId ? "" : undefined}
      role="menu"
      aria-label={menu.parentId ? "新增下游卡片" : "添加节点"}
      style={{ left: position.x, top: position.y }}
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
      onKeyDown={(event) => handleAddNodeMenuKey(event, onDismiss)}
    >
      <header className="add-node-header">
        <span>
          {group === "main"
            ? "添加节点"
            : group === "tools"
              ? "创作工具"
              : "插件"}
        </span>
        {group !== "main" && (
          <button type="button" onClick={() => setGroup("main")}>
            返回
          </button>
        )}
      </header>
      <div className="add-node-items" key={group}>
        {choices.map((choice) => (
          <div key={choice.label} className="add-node-entry">
            {choice.dividerBefore && (
              <div className="add-node-divider" role="separator" />
            )}
            <button
              type="button"
              role="menuitem"
              data-pencil-node={choice.pencilNode}
              data-kk-action={
                choice.pencilNode === "qlBDZ" ? "canvas.file.add" : undefined
              }
              aria-label={choice.label}
              aria-description={choice.description}
              aria-disabled={!choice.activate && !choice.group}
              data-unavailable={!choice.activate && !choice.group}
              onClick={() =>
                choice.group ? setGroup(choice.group) : choice.activate?.()
              }
            >
              <span className="add-node-icon-box">
                {choice.pluginIcon || <UiIcon name={choice.icon} size={20} />}
              </span>
              <span className="add-node-label">
                <strong>{choice.label}</strong>
                <small>{choice.description}</small>
              </span>
              {choice.group && <UiIcon name="chevron-right" size={16} />}
            </button>
          </div>
        ))}
      </div>
      {group === "main" && (
        <button
          type="button"
          className="add-node-tools"
          onClick={() => setGroup("tools")}
        >
          创作工具
        </button>
      )}
    </div>,
    document.body,
  );
}
