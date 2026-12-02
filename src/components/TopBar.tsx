import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useDismissible } from "./useDismissible";
import { appPlatform } from "../runtime/appInfo";
import { isTauri } from "@tauri-apps/api/core";
import CompactAppMenu from "./CompactAppMenu";
import WindowControls from "./WindowControls";
import UiIcon from "./UiIcon";
import { useHiddenControlFocus } from "./useHiddenControlFocus";
import { ExtensionSlot } from "../features/extensions/index.ts";
export default function TopBar({
  compact,
  onOpen,
  onToggleSidebar,
  onToggleChat,
  onNewWindow,
  onNewChat,
  onNewTempChat,
  newWindowDisabledReason,
  newChatDisabledReason,
  newTempChatDisabledReason,
  onUndo,
  onRedo,
}: {
  compact: boolean;
  onOpen: (view: string) => void;
  onToggleSidebar: () => void;
  onToggleChat: () => void;
  onNewWindow?: () => void;
  onNewChat?: () => void;
  onNewTempChat?: () => void;
  newWindowDisabledReason?: string;
  newChatDisabledReason?: string;
  newTempChatDisabledReason?: string;
  onUndo?: () => void;
  onRedo?: () => void;
}) {
  const desktop = isTauri();
  const [menu, setMenu] = useState("");
  const navRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const restoreHiddenFocus = useHiddenControlFocus(headerRef, (previous) =>
    previous.matches(".mobile-search")
      ? document.querySelector<HTMLButtonElement>(".sidebar-search")
      : matchMedia("(max-width: 767px)").matches
        ? (headerRef.current?.querySelector<HTMLButtonElement>(
            ".compact-app-trigger",
          ) ??
          headerRef.current?.querySelector<HTMLButtonElement>(
            ".mobile-search",
          ) ??
          null)
        : (navRef.current?.querySelector<HTMLButtonElement>("button") ?? null),
  );
  // The replacement search control mounts with the sidebar at the new breakpoint.
  useLayoutEffect(restoreHiddenFocus, [compact, restoreHiddenFocus]);
  useEffect(() => {
    const media = matchMedia("(max-width: 767px)");
    const change = (): void => {
      if (media.matches) setMenu("");
    };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useDismissible(menu !== "", navRef, () => setMenu(""), triggerRef);
  const entries: Record<
    string,
    { text: string; action: () => void; disabledReason?: string }[]
  > = {
    文件: [
      {
        text: "新建窗口",
        disabledReason: newWindowDisabledReason,
        action: () =>
          onNewWindow
            ? onNewWindow()
            : window.open(window.location.href, "_blank"),
      },
      {
        text: "新建聊天",
        disabledReason:
          newChatDisabledReason ??
          (!onNewChat ? "多聊天隔离尚未完成，暂不可新建聊天。" : undefined),
        action: () => (onNewChat ? onNewChat() : onOpen("chat")),
      },
      {
        text: "新建临时聊天",
        disabledReason:
          newTempChatDisabledReason ??
          (!onNewTempChat
            ? "临时聊天的历史与记忆隔离尚未完成，暂不可用。"
            : undefined),
        action: () => (onNewTempChat ? onNewTempChat() : onOpen("chat")),
      },
      { text: "项目库", action: () => onOpen("projects") },
      { text: "资产管理", action: () => onOpen("assets") },
      { text: "提示词库", action: () => onOpen("prompts") },
    ],
    编辑: [
      {
        text: "撤销",
        action: () => {
          if (onUndo) onUndo();
          else window.dispatchEvent(new CustomEvent("kk:canvas-undo"));
        },
      },
      {
        text: "重做",
        action: () => {
          if (onRedo) onRedo();
          else window.dispatchEvent(new CustomEvent("kk:canvas-redo"));
        },
      },
      { text: "剪切", action: () => document.execCommand("cut") },
      { text: "复制", action: () => document.execCommand("copy") },
      {
        text: "粘贴",
        action: () => {
          navigator.clipboard
            ?.readText?.()
            .then((text) => {
              if (text) document.execCommand("insertText", false, text);
            })
            .catch(() => {});
        },
      },
      { text: "全选", action: () => document.execCommand("selectAll") },
      { text: "设置", action: () => onOpen("settings") },
    ],
    窗口: [
      { text: "展开 / 收起侧边栏", action: onToggleSidebar },
      { text: "展开 / 收起对话", action: onToggleChat },
      { text: "任务工作台", action: () => onOpen("tasks") },
    ],
    帮助: [
      { text: "使用说明", action: () => onOpen("help") },
      { text: "快捷按键", action: () => onOpen("shortcuts") },
    ],
  };
  return (
    <header
      className={`topbar${desktop ? " desktop-titlebar" : ""}`}
      data-tauri-drag-region={desktop ? "" : undefined}
      data-pencil-node="bxry6"
      ref={headerRef}
    >
      <strong data-tauri-drag-region={desktop ? "" : undefined}>
        KK Design
      </strong>
      <nav ref={navRef} aria-label="应用菜单" data-pencil-node="EHtjP">
        {Object.entries(entries).map(([label, items]) => (
          <div className="top-menu" key={label}>
            <button
              aria-expanded={menu === label}
              onClick={(event) => {
                triggerRef.current = event.currentTarget;
                setMenu(menu === label ? "" : label);
              }}
            >
              {label}
            </button>
            {menu === label && (
              <div className="menu-popover">
                {items.map((item) => (
                  <button
                    key={item.text}
                    disabled={Boolean(item.disabledReason)}
                    title={item.disabledReason}
                    onClick={() => {
                      setMenu("");
                      triggerRef.current?.focus({ preventScroll: true });
                      item.action();
                    }}
                  >
                    {item.text}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>
      <button
        className="mobile-search"
        aria-label="搜索"
        title="搜索"
        onClick={() => onOpen("search")}
      >
        <UiIcon name="search" size={24} />
      </button>
      <button
        className="mobile-project-switch"
        aria-label="切换项目"
        title="切换项目"
        onClick={() => onOpen("projects")}
      >
        <UiIcon name="archive" size={24} />
      </button>
      <button
        className="mobile-settings"
        aria-label="打开设置"
        title="打开设置"
        onClick={() => onOpen("settings")}
      >
        <UiIcon name="settings" size={24} />
      </button>
      <ExtensionSlot id="titlebar.actions" />
      {desktop ? (
        <WindowControls />
      ) : (
        <span className="preview-label">{appPlatform()}</span>
      )}
      <CompactAppMenu entries={entries} />
    </header>
  );
}
