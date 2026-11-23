import UiIcon from "../UiIcon";
import {
  scopes,
  sections,
  type AssetScope,
  type AssetSection,
} from "./assetBrowser";

export default function AssetPanelHeader({
  onClose,
  onOpenStoryboard,
  browser,
  collapsed,
  onToggle,
}: {
  browser?: { scope: AssetScope; section: AssetSection };
  collapsed?: boolean;
  onToggle?: () => void;
  onClose: () => void;
  onOpenStoryboard?: () => void;
}) {
  return (
    <header className="asset-header workspace-page-heading">
      <h2>
        {browser && browser.section !== "all"
          ? `${sections[browser.section]} · ${scopes[browser.scope]}`
          : "资产管理"}
      </h2>
      {onToggle && (
        <button
          type="button"
          aria-expanded={!collapsed}
          aria-label={collapsed ? "展开资产面板" : "收起资产面板"}
          onClick={onToggle}
        >
          <UiIcon name={collapsed ? "add" : "minus"} size={16} />
        </button>
      )}
      {onOpenStoryboard && (
        <button
          type="button"
          className="ui-button asset-storyboard-btn"
          aria-label="分镜创作流"
          title="分镜创作流"
          onClick={onOpenStoryboard}
        >
          <UiIcon name="clapperboard" size={16} />
        </button>
      )}
      <button
        type="button"
        className="workspace-back"
        aria-label="关闭资产管理"
        title="返回工作区"
        onClick={onClose}
      >
        <UiIcon name={onToggle ? "close" : "arrow-left"} size={16} />
      </button>
    </header>
  );
}
