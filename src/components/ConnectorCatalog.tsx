import { useState } from "react";
import UiIcon, { type UiIconName } from "./UiIcon";
import { Button } from "./ui";

type Connector = {
  id: string;
  name: string;
  icon: UiIconName;
  category: string;
  description: string;
  requirement: string;
};
// 等 A 的 featureFlags.connectorRemote；该批条目未开放，先不渲染
const SHOW_UNFINISHED: boolean = false;
const REMOTE_CONNECTOR_IDS = new Set(["fastmoss", "apify", "libtv"]);

const CONNECTORS: Connector[] = [
  {
    id: "blender",
    name: "Blender",
    icon: "layers",
    category: "3D 与动画",
    description: "在本地 Blender 中创建、检查和迭代 3D 场景。",
    requirement: "需要本机安装 Blender，并安装桌面连接器。",
  },
  {
    id: "photoshop",
    name: "Photoshop",
    icon: "brush",
    category: "设计工具",
    description: "读取 Photoshop 文档并把可编辑设计交给 Agent。",
    requirement: "需要本机安装 Photoshop，并安装桌面连接器。",
  },
  {
    id: "after-effects",
    name: "After Effects",
    icon: "video-edit",
    category: "视频工具",
    description: "在本地合成工程中检查图层、时间线和动效参数。",
    requirement: "需要本机安装 After Effects，并安装桌面连接器。",
  },
  {
    id: "houdini",
    name: "Houdini",
    icon: "workflow",
    category: "3D 与特效",
    description: "让 Agent 读取 Houdini 工程结构和节点信息。",
    requirement: "需要本机安装 Houdini，并安装桌面连接器。",
  },
  {
    id: "touchdesigner",
    name: "TouchDesigner",
    icon: "sparkles",
    category: "实时视觉",
    description: "检查实时视觉网络和可编辑参数。",
    requirement: "需要本机安装 TouchDesigner，并安装桌面连接器。",
  },
  {
    id: "unity",
    name: "Unity",
    icon: "boxes",
    category: "游戏与交互",
    description: "读取 Unity 项目资源和场景结构。",
    requirement: "需要本机安装 Unity，并安装桌面连接器。",
  },
  {
    id: "unreal",
    name: "Unreal Engine",
    icon: "cpu",
    category: "游戏与交互",
    description: "检查 Unreal Engine 工程中的场景和资产。",
    requirement: "需要本机安装 Unreal Engine，并安装桌面连接器。",
  },
  {
    id: "fastmoss",
    name: "FastMoss",
    icon: "globe",
    category: "电商研究",
    description: "连接电商研究数据，辅助整理竞品和内容方向。",
    requirement: "需要用户配置受信任的 MCP 服务地址。",
  },
  {
    id: "apify",
    name: "Apify",
    icon: "database",
    category: "数据工具",
    description: "将受信任的本地数据工具接入工作流。",
    requirement: "需要用户配置受信任的 MCP 服务地址。",
  },
  {
    id: "libtv",
    name: "LibTV",
    icon: "video",
    category: "内容研究",
    description: "连接内容研究工具并查看可发现的工具清单。",
    requirement: "需要用户配置受信任的 MCP 服务地址。",
  },
];

export default function ConnectorCatalog({
  query,
  onOpenMcp,
  browse,
  onOpenConnections,
}: {
  query: string;
  onOpenMcp?: () => void;
  browse: boolean;
  onOpenConnections: () => void;
}) {
  const [category, setCategory] = useState("全部");
  const available = CONNECTORS.filter(
    (item) => SHOW_UNFINISHED || !REMOTE_CONNECTOR_IDS.has(item.id),
  );
  const categories = [
    "全部",
    ...new Set(available.map((item) => item.category)),
  ];
  const normalized = query.trim().toLowerCase();
  const visible = available.filter(
    (item) =>
      (!browse || category === "全部" || item.category === category) &&
      `${item.name}${item.category}${item.description}`
        .toLowerCase()
        .includes(normalized),
  );
  const cards =
    browse && category === "全部" && !normalized
      ? visible.slice(0, 3)
      : visible;
  return (
    <div
      className="extension-plugin-library"
      data-pencil-node={browse ? "M5oRm8" : undefined}
    >
      <h2 className="catalog-section-title">
        {browse ? "浏览插件" : "插件工具服务"}
      </h2>
      {browse && (
        <div
          className="extensions-category-filters"
          role="group"
          aria-label="插件用途"
        >
          {categories.map((item) => (
            <Button
              key={item}
              heightTier="32px"
              variant="ghost"
              aria-pressed={item === category}
              data-kk-action="extensions.filter-plugins"
              onClick={() => setCategory(item)}
            >
              {item}
            </Button>
          ))}
        </div>
      )}
      <div
        className={`catalog-card-grid ${browse ? "extension-plugin-grid" : "connector-card-grid extension-connection-grid"}`}
      >
        {cards.map((connector) => (
          <article
            className="catalog-card extension-plugin-card"
            key={connector.id}
          >
            <div className="catalog-card-body">
              <div className="connector-title-row">
                {!browse && <UiIcon name={connector.icon} size={16} />}
                <strong>{connector.name}</strong>
                {browse ? (
                  <Button
                    heightTier="44px"
                    variant="ghost"
                    prefixIcon="plus"
                    aria-label={`配置 ${connector.name}`}
                    title={connector.requirement}
                    disabled={!onOpenMcp}
                    data-kk-action="extensions.connect-in-settings"
                    onClick={onOpenMcp}
                  />
                ) : (
                  <small className="connector-status-tag">需手动配置</small>
                )}
              </div>
              <p>{connector.description}</p>
            </div>
            {browse ? (
              <small className="connector-status-tag">需手动配置</small>
            ) : (
              <button
                type="button"
                className="ui-button"
                data-kk-action="extensions.connect-in-settings"
                onClick={onOpenMcp}
                disabled={!onOpenMcp}
              >
                前往设置连接
              </button>
            )}
          </article>
        ))}
      </div>
      {!visible.length && (
        <div className="catalog-empty" role="status">
          <strong>没有匹配的连接器</strong>
          <p>可以清空搜索后浏览全部目录。</p>
        </div>
      )}
      {browse && (
        <Button
          heightTier="32px"
          variant="ghost"
          data-kk-action="extensions.open-plugin-connections"
          onClick={onOpenConnections}
        >
          查看插件连接
        </Button>
      )}
    </div>
  );
}
