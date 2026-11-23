import type { RefObject } from "react";
import UiIcon from "./UiIcon";

/**
 * 侧栏"项目"区标题行：标题（点击整体折叠/展开）+ 右侧筛选排序与
 * 新建文件夹两个操作按钮 + 原生打开本地项目入口 + 显示范围/排序方式菜单。
 */
export default function SidebarProjectHeader({
  expanded,
  projectFilter,
  sortMode,
  projectMenuOpen,
  menuRef,
  filterTriggerRef,
  onToggleTitle,
  onToggleMenu,
  onCloseMenu,
  onCreateFolder,
  onFilterChange,
  onSortChange,
  canEditProjects,
  showTrash,
  trashCount,
  onToggleTrash,
  onOpenLocalProject,
  localProjectsAvailable = false,
}: {
  expanded: boolean;
  projectFilter: "all" | "ungrouped";
  sortMode: "manual" | "recent" | "priority";
  projectMenuOpen: boolean;
  menuRef: RefObject<HTMLDivElement>;
  filterTriggerRef: RefObject<HTMLButtonElement>;
  onToggleTitle: () => void;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onCreateFolder: () => void;
  onFilterChange: (value: "all" | "ungrouped") => void;
  onSortChange: (value: "manual" | "recent" | "priority") => void;
  canEditProjects: boolean;
  showTrash: boolean;
  trashCount: number;
  onToggleTrash: () => void;
  onOpenLocalProject?: () => void;
  localProjectsAvailable?: boolean;
}) {
  return (
    <div className="project-groups-header">
      <button
        type="button"
        className="project-groups-title"
        aria-expanded={expanded}
        onClick={onToggleTitle}
      >
        项目{" "}
        <span className="sidebar-heading-chevron">
          <UiIcon name="chevron-down" size={12} />
        </span>
      </button>
      <div className="project-groups-actions">
        <button
          type="button"
          ref={filterTriggerRef}
          className="project-groups-action"
          aria-label="项目显示与排序"
          aria-expanded={projectMenuOpen}
          title="项目显示与排序"
          onClick={onToggleMenu}
        >
          <span className="sidebar-action-glyph sidebar-action-ellipsis">
            <UiIcon name="ellipsis" size={12} />
          </span>
        </button>
        <button
          type="button"
          className="project-groups-action"
          aria-label="创建项目文件夹"
          title={canEditProjects ? "创建持久项目文件夹" : "项目存储尚未就绪"}
          disabled={!canEditProjects}
          onClick={onCreateFolder}
        >
          <span className="sidebar-action-glyph sidebar-action-plus">
            <UiIcon name="plus" size={12} />
          </span>
        </button>
      </div>
      {/* Direct native entry for opening a local MiniMax / KK workspace. Kept as
          a sibling of .project-groups-actions so the display/sort action pair and
          its existing accessibility contract stay unchanged. */}
      <button
        type="button"
        className="project-groups-action project-groups-local-open"
        aria-label="打开本地项目"
        title={
          localProjectsAvailable
            ? "打开本地 MiniMax / KK 工程"
            : "仅桌面客户端可打开本地工程"
        }
        disabled={!localProjectsAvailable || !onOpenLocalProject}
        onClick={() => onOpenLocalProject?.()}
      >
        <span className="sidebar-action-glyph">
          <UiIcon name="folder-open" size={12} />
        </span>
      </button>
      {projectMenuOpen && (
        <div
          ref={menuRef}
          className="project-groups-menu"
          role="menu"
          aria-label="项目显示与排序"
        >
          <div className="project-menu-section-label">显示范围</div>
          {(["all", "ungrouped"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="menuitemradio"
              aria-checked={projectFilter === value}
              onClick={() => {
                onFilterChange(value);
                onCloseMenu();
              }}
            >
              {value === "all" ? "显示全部项目" : "仅显示未分组"}
            </button>
          ))}
          <div className="project-menu-section-label">排序方式</div>
          {(["manual", "recent", "priority"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="menuitemradio"
              disabled={!canEditProjects}
              aria-checked={sortMode === value}
              title={
                !canEditProjects
                  ? "项目存储尚未就绪"
                  : value === "priority"
                    ? "状态不明、失败和进行中的任务优先"
                    : undefined
              }
              onClick={() => {
                onSortChange(value);
                onCloseMenu();
              }}
            >
              {value === "manual"
                ? "项目原有顺序"
                : value === "recent"
                  ? "最近更新"
                  : "任务状态优先"}
            </button>
          ))}
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={showTrash}
            aria-label={showTrash ? "返回项目" : `项目垃圾箱 (${trashCount})`}
            onClick={() => {
              onToggleTrash();
              onCloseMenu();
              filterTriggerRef.current?.focus({ preventScroll: true });
            }}
          >
            {showTrash ? "返回项目" : `项目垃圾箱 (${trashCount})`}
          </button>
        </div>
      )}
    </div>
  );
}
