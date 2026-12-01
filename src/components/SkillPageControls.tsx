import UiIcon from "./UiIcon";
import { useRef, type RefObject } from "react";
import { Button } from "./ui";
import { SlidingPillIndicator } from "./ui/SlidingPillIndicator";

export type ExtensionView = "skills" | "plugins";
const VIEWS = [
  { id: "skills", label: "技能" },
  { id: "plugins", label: "插件" },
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
  showGallery,
  showPluginConnections,
  onShowGallery,
  onOpenMcp,
  onOpenPlugins,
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
  showGallery: boolean;
  showPluginConnections: boolean;
  onShowGallery: (show: boolean) => void;
  onOpenMcp?: () => void;
  onOpenPlugins?: () => void;
}) {
  const active = VIEWS.find((item) => item.id === view)!;
  const titleTabs = useRef<HTMLDivElement>(null);
  return (
    <>
      {showPluginConnections ? (
        <header className="catalog-page-header">
          <div>
            <h1>插件连接与权限</h1>
            <p>管理工具服务、连接状态与授权范围。</p>
          </div>
          <div className="catalog-page-actions">
            <Button
              heightTier="32px"
              variant="primary"
              isPill
              data-kk-action="extensions.open-mcp-settings"
              onClick={onOpenMcp}
              disabled={!onOpenMcp}
            >
              连接设置
            </Button>
          </div>
        </header>
      ) : (
        <h1 className="visually-hidden">扩展</h1>
      )}
      <div className="extensions-filter-bar" data-pencil-node="Z20jW1">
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
              data-kk-action={`extensions.view-${item.id}`}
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
            variant="pill"
          />
        </div>
        <div className="extensions-library-toolbar">
          {!showPluginConnections && (
            <div
              className="extensions-library-scopes"
              role="group"
              aria-label={`${active.label}目录视图`}
            >
              <button
                type="button"
                aria-pressed={showGallery}
                data-kk-action={`extensions.browse-${view}`}
                onClick={() => onShowGallery(true)}
              >
                {active.label}广场
              </button>
              <button
                type="button"
                aria-pressed={!showGallery}
                data-kk-action={`extensions.my-${view}`}
                onClick={() => onShowGallery(false)}
              >
                我的{active.label}
              </button>
            </div>
          )}
          <div className="catalog-page-toolbar">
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
            <label className="catalog-page-search">
              <UiIcon name="search" size={16} />
              <input
                aria-label={
                  view === "skills"
                    ? "搜索 技能"
                    : showPluginConnections
                      ? "搜索插件连接"
                      : "搜索插件"
                }
                value={query}
                onChange={(event) => onQuery(event.target.value)}
                placeholder={
                  view === "skills"
                    ? "搜索技能名称或用途"
                    : showPluginConnections
                      ? "搜索插件连接"
                      : "搜索插件"
                }
              />
            </label>
            {view === "skills" && (
              <>
                <Button
                  heightTier="32px"
                  isPill
                  data-kk-action="extensions.import-skill"
                  onClick={() => fileInput.current?.click()}
                >
                  导入技能
                </Button>
                <Button
                  heightTier="32px"
                  variant="primary"
                  isPill
                  data-kk-action="extensions.create-skill"
                  onClick={onCreate}
                >
                  新建技能
                </Button>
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
              </>
            )}
            {view === "plugins" && !showPluginConnections && (
              <Button
                heightTier="32px"
                variant="primary"
                isPill
                data-kk-action="extensions.open-plugin-settings"
                onClick={onOpenPlugins}
                disabled={!onOpenPlugins}
              >
                自定义插件
              </Button>
            )}
          </div>
        </div>
      </div>
      {status && (
        <p className="catalog-page-status" role="status">
          {status}
        </p>
      )}
    </>
  );
}
