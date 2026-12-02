import UiIcon from "../UiIcon";
import {
  getAssetTags,
  type Asset,
  type AssetFilter,
} from "../../domain/assets";
import AssetFilterControls from "./AssetFilterControls";
import {
  scopes,
  sections,
  type AssetScope,
  type AssetSection,
} from "./assetBrowser";

export type AssetPanelTab = "canvas" | "assets" | "trash";

interface AssetPanelNavigationProps {
  browser?: {
    scope: AssetScope;
    section: AssetSection;
    onScope: (scope: AssetScope) => void;
    onSection: (section: AssetSection) => void;
  };
  docked?: boolean;
  tab: AssetPanelTab;
  view: "grid" | "list";
  filter: AssetFilter;
  sourceFilter: string;
  source: Asset[];
  resultCount: number;
  resourcePacks?: string[];
  onTab: (tab: AssetPanelTab) => void;
  onView: (view: "grid" | "list") => void;
  onFilter: (patch: Partial<AssetFilter>) => void;
  onSource: (source: string) => void;
  multi: boolean;
  onStartMulti: () => void;
}

const VIEW_ICONS = {
  "asset-grid": "grid-2x2",
  "asset-list": "list",
  search: "search",
} as const;

const SCOPE_ICONS = {
  canvas: "expand",
  project: "folder",
  all: "layers",
} as const;
const SECTION_ICONS = {
  all: "list",
  liked: "heart",
  saved: "star",
  tagged: "tag",
} as const;

export default function AssetPanelNavigation({
  browser,
  docked,
  tab,
  view,
  filter,
  sourceFilter,
  source,
  resultCount,
  resourcePacks,
  onTab,
  onView,
  onFilter,
  onSource,
  multi,
  onStartMulti,
}: AssetPanelNavigationProps) {
  const scopeOrder: AssetScope[] = docked
    ? ["canvas", "project", "all"]
    : ["all", "project", "canvas"];
  return (
    <>
      <div className="asset-space-navigation">
        {browser && tab === "canvas" && (
          <>
            {!docked && <span className="asset-group-heading">浏览范围</span>}
            <div className="asset-tabs" role="group" aria-label="浏览范围">
              {scopeOrder.map((key) => (
                <button
                  key={key}
                  aria-pressed={browser.scope === key}
                  onClick={() => browser.onScope(key)}
                >
                  {!docked && <UiIcon name={SCOPE_ICONS[key]} size={16} />}
                  {scopes[key]}
                </button>
              ))}
            </div>
            {!docked && <span className="asset-group-heading">内容分区</span>}
            <div className="asset-tabs" role="group" aria-label="内容分区">
              {(Object.keys(sections) as AssetSection[]).map((key) => (
                <button
                  key={key}
                  aria-pressed={browser.section === key}
                  onClick={() => browser.onSection(key)}
                >
                  {!docked && <UiIcon name={SECTION_ICONS[key]} size={16} />}
                  {sections[key]}
                </button>
              ))}
            </div>
          </>
        )}
        {!docked && (
          <div className="asset-tabs" role="tablist" aria-label="资源范围">
            {(["canvas", "assets"] as const).map((value) => (
              <button
                key={value}
                role="tab"
                aria-selected={tab === value}
                onClick={() => onTab(value)}
              >
                {value === "canvas" ? "画布" : "资产"}
              </button>
            ))}
            <button
              role="tab"
              className="asset-tab-trash"
              aria-label="垃圾箱"
              title="垃圾箱"
              aria-selected={tab === "trash"}
              onClick={() => onTab("trash")}
            >
              <UiIcon name="delete" size={16} /> 回收站
            </button>
          </div>
        )}
      </div>
      <div className="asset-search-row">
        <label className="asset-search">
          <UiIcon name="search" size={16} />
          <input
            aria-label="搜索文件"
            placeholder={
              docked && browser && browser.section !== "all"
                ? `搜索${scopes[browser.scope]}中的${sections[browser.section]}`
                : browser
                  ? "搜索资产或标签"
                  : "搜索文件"
            }
            value={filter.query}
            onChange={(e) => onFilter({ query: e.target.value })}
          />
        </label>
      </div>
      <AssetFilterControls
        compact={docked}
        filter={filter}
        tags={Array.from(new Set(source.flatMap(getAssetTags)))}
        resourcePacks={resourcePacks}
        sourceFilter={sourceFilter}
        onFilter={onFilter}
        onSource={onSource}
      >
        <div className="asset-view" role="group" aria-label="排列方式">
          <button
            aria-label="列表视图"
            aria-pressed={view === "list"}
            onClick={() => onView("list")}
          >
            <UiIcon name={VIEW_ICONS["asset-list"]} size={16} />
          </button>
          <button
            aria-label="网格视图"
            aria-pressed={view === "grid"}
            onClick={() => onView("grid")}
          >
            <UiIcon name={VIEW_ICONS["asset-grid"]} size={16} />
          </button>
        </div>
        {!docked && !multi && (
          <button
            type="button"
            className="kk-button kk-button--secondary asset-multi-toggle"
            data-pencil-node="rt3d0"
            data-kk-action="asset-multi-select"
            onClick={onStartMulti}
          >
            多选
          </button>
        )}
      </AssetFilterControls>
      {!docked && (
        <p className="asset-result-count">
          {tab === "trash"
            ? "回收站"
            : tab === "assets"
              ? "主体资产"
              : browser && browser.section !== "all"
                ? sections[browser.section]
                : scopes[browser?.scope ?? "all"]}{" "}
          · {resultCount} 项
        </p>
      )}
    </>
  );
}
