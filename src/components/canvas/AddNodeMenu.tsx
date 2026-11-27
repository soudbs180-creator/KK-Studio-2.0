import { useAddNodeMenuPosition } from "./useAddNodeMenuPosition";
import { supportsComfyDevice } from "../../features/comfyui/index.ts";
import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDismissible } from "../useDismissible";
import type { CanvasItemKind } from "../../domain/canvasItems";
import type { AddMenuState } from "./useCanvasAddMenu";
import {
  pluginStore,
  listPluginNodeDefinitions,
  getPluginNodesRevision,
  subscribePluginNodes,
} from "../../features/plugins/index.ts";
import UiIcon, { type UiIconName } from "../UiIcon";
import "../../styles/node-menu.css";

type Choice = {
  label: string;
  icon: UiIconName;
  description: string;
  activate?: () => void;
  group?: "tools" | "plugins";
  open?: boolean;
  recommended?: boolean;
  dividerBefore?: boolean;
  pluginIcon?: ReactNode;
};

export default function AddNodeMenu(props: {
  menu: AddMenuState;
  onChoose: (kind: CanvasItemKind) => void;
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
  const pluginState = useSyncExternalStore(
    pluginStore.subscribe,
    pluginStore.getState,
  );
  useSyncExternalStore(subscribePluginNodes, getPluginNodesRevision);
  const enabledIds = new Set(
    pluginState.plugins.filter((r) => r.enabled).map((r) => r.id),
  );
  const pluginEntries = listPluginNodeDefinitions().filter(
    (e) =>
      enabledIds.has(e.pluginId) && e.definition.showInCreateMenu !== false,
  );
  const [group, setGroup] = useState<"main" | "tools" | "plugins">("main");
  const [selected, select] = useState<string>();
  const [hovered, setHovered] = useState<string>();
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
  const plugins: Choice[] = pluginEntries.map(({ definition }) => ({
    label: definition.title,
    icon: "puzzle",
    pluginIcon: definition.icon as ReactNode,
    description: definition.description ?? definition.title,
    activate: onChoosePlugin
      ? () => onChoosePlugin(definition.type)
      : undefined,
  }));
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
              recommended: true,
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
            {
              label: "3D 导演镜头台",
              icon: "boxes",
              description: "布置三维场景并调整机位",
              dividerBefore: true,
              activate: onOpenDirector,
              open: true,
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
  const chosen = choices.find((choice) => choice.label === selected);
  function navigate(next: typeof group) {
    select(undefined);
    setGroup(next);
  }
  return createPortal(
    <div
      ref={ref}
      className="add-node-menu"
      data-pencil-node="AJPbt"
      role="menu"
      aria-label={menu.parentId ? "新增下游卡片" : "添加节点"}
      style={{ left: position.x, top: position.y }}
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        event.stopPropagation();
        if (event.key === "Tab") onDismiss();
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key))
          return;
        event.preventDefault();
        const buttons = [
          ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
            "button:not(:disabled)",
          ),
        ];
        const index = buttons.indexOf(
          document.activeElement as HTMLButtonElement,
        );
        const next =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? buttons.length - 1
              : (index +
                  (event.key === "ArrowDown" ? 1 : -1) +
                  buttons.length) %
                buttons.length;
        buttons[next]?.focus({ preventScroll: true });
        buttons[next]?.scrollIntoView({ block: "nearest" });
      }}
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
          <button type="button" onClick={() => navigate("main")}>
            返回
          </button>
        )}
      </header>
      <div
        className="add-node-items"
        key={group}
        onPointerLeave={() => setHovered(undefined)}
      >
        {choices.map((choice) => (
          <div key={choice.label} className="add-node-entry">
            {choice.dividerBefore && (
              <div className="add-node-divider" role="separator" />
            )}
            <button
              type="button"
              role="menuitem"
              aria-label={choice.label}
              aria-description={choice.description}
              data-selected={selected === choice.label}
              data-unavailable={!choice.activate && !choice.group}
              onPointerEnter={() => setHovered(choice.label)}
              onFocus={() => setHovered(choice.label)}
              onClick={() =>
                choice.group ? navigate(choice.group) : select(choice.label)
              }
              onDoubleClick={() => {
                if (!choice.group && choice.activate) choice.activate();
              }}
            >
              <span className="add-node-icon-box">
                {choice.pluginIcon || <UiIcon name={choice.icon} size={20} />}
              </span>
              <span className="add-node-label">
                <span className="add-node-title-row">
                  <strong>{choice.label}</strong>
                  {choice.recommended && (
                    <em className="add-node-badge">推荐</em>
                  )}
                </span>
                {(selected === choice.label || hovered === choice.label) && (
                  <small>{choice.description}</small>
                )}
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
          onClick={() => navigate("tools")}
        >
          创作工具
        </button>
      )}
      {chosen && (
        <button
          type="button"
          className="add-node-confirm"
          disabled={!chosen.activate}
          onClick={chosen.activate}
        >
          {chosen.activate
            ? (chosen.open || group === "tools" ? "打开" : "添加") +
              chosen.label
            : "暂不可用"}
        </button>
      )}
    </div>,
    document.body,
  );
}
