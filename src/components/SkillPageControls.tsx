import UiIcon from "./UiIcon";
import { useRef, type RefObject } from "react";
import { SlidingPillIndicator } from "./ui/SlidingPillIndicator";

export type ExtensionView = "skills" | "plugins" | "connectors" | "partners";
const VIEWS = [
  {
    id: "skills",
    label: "技能",
    description: "把常用方法整理成可复用的指令。",
  },
  { id: "plugins", label: "插件", description: "管理已安装插件。" },
  {
    id: "connectors",
    label: "MCP",
    description: "连接工具，让 AI 使用外部能力。",
  },
  {
    id: "partners",
    label: "协作伙伴",
    description: "按任务选择擅长该工作的 AI 角色。",
  },
] as const;

export default function SkillPageControls({
  view,
  query,
  status,
  category,
  categories,
  onCategory,
  fileInput,
  onView,
  onQuery,
  onCreate,
  onImport,
  onOpenMcp,
  onOpenModels,
}: {
  view: ExtensionView;
  query: string;
  status: string;
  category: string;
  categories: string[];
  onCategory: (category: string) => void;
  fileInput: RefObject<HTMLInputElement>;
  onView: (view: ExtensionView) => void;
  onQuery: (query: string) => void;
  onCreate: () => void;
  onImport: (file: File) => void;
  onOpenMcp?: () => void;
  onOpenModels?: () => void;
}) {
  const active = VIEWS.find((item) => item.id === view)!;
  const titleTabs = useRef<HTMLDivElement>(null);
  return (
    <>
      <header className="catalog-page-header">
        <div>
          <h1>扩展</h1>
          <p>
            {view === "skills"
              ? "管理技能、插件与 MCP，按需加入创作。"
              : active.description}
          </p>
        </div>
        <div className="catalog-page-actions">
          {view === "skills" && (
            <>
              <button
                type="button"
                className="ui-button"
                onClick={() => fileInput.current?.click()}
              >
                导入
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={onCreate}
              >
                新建技能
              </button>
            </>
          )}
          {view === "connectors" && (
            <button
              type="button"
              className="primary-button"
              onClick={onOpenMcp}
              disabled={!onOpenMcp}
              title={!onOpenMcp ? "请从设置 › 扩展 › MCP 配置工具" : undefined}
            >
              配置 MCP
            </button>
          )}
          {view === "partners" && onOpenModels && (
            <button type="button" className="ui-button" onClick={onOpenModels}>
              模型接入
            </button>
          )}
          <input
            ref={fileInput}
            hidden
            type="file"
            accept=".json,.md,.txt"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onImport(file);
              event.currentTarget.value = "";
            }}
          />
        </div>
      </header>
      <div
        className="catalog-page-tabs catalog-page-top-tabs"
        ref={titleTabs}
        role="tablist"
        aria-label="扩展分类"
      >
        {VIEWS.map((item, index) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={view === item.id}
            tabIndex={view === item.id ? 0 : -1}
            aria-controls="extensions-catalog-panel"
            id={`extensions-catalog-tab-${item.id}`}
            onClick={() => onView(item.id)}
            onKeyDown={(event) => {
              const next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? VIEWS.length - 1
                    : event.key === "ArrowRight"
                      ? (index + 1) % VIEWS.length
                      : event.key === "ArrowLeft"
                        ? (index + VIEWS.length - 1) % VIEWS.length
                        : -1;
              if (next < 0) return;
              event.preventDefault();
              onView(VIEWS[next].id);
              event.currentTarget.parentElement
                ?.querySelectorAll<HTMLButtonElement>("[role='tab']")
                .item(next)
                .focus();
            }}
          >
            {item.label}
          </button>
        ))}
        <SlidingPillIndicator
          containerRef={titleTabs}
          activeKey={view}
          variant={view === "skills" ? "pill" : "line"}
        />
      </div>
      {status && (
        <p className="catalog-page-status" role="status">
          {status}
        </p>
      )}
      {view !== "plugins" && (
        <div className="catalog-page-toolbar">
          {view === "connectors" && (
            <span className="extension-boundary">工具与服务</span>
          )}
          <label className="catalog-page-search">
            <UiIcon name="search" size={16} />
            <input
              aria-label={`搜索 ${active.label}`}
              value={query}
              onChange={(event) => onQuery(event.target.value)}
              placeholder={
                view === "skills"
                  ? "搜索技能名称或用途"
                  : `搜索 ${active.label}`
              }
            />
          </label>
          {view === "skills" && (
            <details className="skill-filters">
              <summary>{category === "全部" ? "筛选" : category}</summary>
              <div
                className="catalog-categories"
                role="group"
                aria-label="Skill分类"
              >
                {["全部", ...categories].map((item) => (
                  <button
                    key={item}
                    type="button"
                    className="ui-capsule"
                    aria-pressed={category === item}
                    onClick={() => onCategory(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </details>
          )}
        </div>
      )}
      {view === "connectors" && (
        <details className="extension-help">
          <summary>使用说明</summary>
          <p>
            MCP
            用于连接工具。请在设置中配置受信任的服务；目录中的桌面连接器安装尚未接入。
          </p>
        </details>
      )}
    </>
  );
}
