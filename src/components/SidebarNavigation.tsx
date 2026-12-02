import SidebarIcon from "./SidebarIcon";
import UiIcon, { type UiIconName } from "./UiIcon";

type NavItem = {
  id: string;
  label: string;
  compact: string;
  icon: string;
  phoneOnly?: boolean;
  railOnly?: boolean;
};

const ITEMS: NavItem[] = [
  { id: "landing", label: "开始创作", compact: "创作", icon: "add" },
  {
    id: "chat",
    label: "对话",
    compact: "对话",
    icon: "chat",
    phoneOnly: true,
  },
  { id: "projects", label: "项目库", compact: "项目", icon: "archive" },
  {
    id: "assets",
    label: "资产库",
    compact: "资产",
    icon: "assets",
    railOnly: true,
  },
  { id: "skills", label: "扩展", compact: "扩展", icon: "skill" },
];

const COMPACT_ITEMS: { id: string; label: string; icon: UiIconName }[] = [
  { id: "landing", label: "首页", icon: "layout-grid" },
  { id: "chat", label: "对话", icon: "message-square" },
  { id: "projects", label: "项目库", icon: "folder" },
  { id: "assets", label: "资产", icon: "image" },
  { id: "settings", label: "设置", icon: "settings" },
];

/** One navigation model for a desktop rail, tablet rail and phone tab bar. */
export default function SidebarNavigation({
  active,
  compactLabels,
  onNavigate,
  phone = false,
  compact = false,
  workspaceRail = false,
}: {
  active: string;
  compactLabels: boolean;
  onNavigate: (id: string) => void;
  phone?: boolean;
  compact?: boolean;
  workspaceRail?: boolean;
}) {
  if (compact)
    return (
      <nav
        className="compact-navigation"
        aria-label="主导航"
        data-pencil-node="Lk9QN"
      >
        {COMPACT_ITEMS.map(({ id, label, icon }) => (
          <button
            key={id}
            type="button"
            aria-current={active === id ? "page" : undefined}
            onClick={() => onNavigate(id)}
          >
            <UiIcon name={icon} size={20} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    );
  const items = ITEMS.filter(
    (item) =>
      (phone ? !item.railOnly : !item.phoneOnly) &&
      (!workspaceRail || item.id !== "assets"),
  );
  return (
    <nav className="primary-nav" aria-label="主导航" data-pencil-node="opoKL">
      {items.map(({ id, label, compact, icon }) => (
        <button
          key={id}
          aria-current={active === id ? "page" : undefined}
          aria-label={label}
          title={label}
          onClick={() => onNavigate(id)}
        >
          <SidebarIcon name={icon} />
          <span className="nav-label">{compactLabels ? compact : label}</span>
        </button>
      ))}
    </nav>
  );
}
