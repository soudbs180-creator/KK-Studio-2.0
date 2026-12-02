import BrandLogo from "./BrandLogo";
import UiIcon, { type UiIconName } from "./UiIcon";

const ICONS: Record<string, UiIconName> = {
  add: "plus",
  archive: "archive",
  skill: "puzzle",
  localModel: "sliders-horizontal",
  workflow: "workflow",
  chat: "message-square",
  assets: "image",
  tasks: "clipboard-list",
  search: "search",
  toggle: "panel-left-close",
  expand: "panel-left-open",
  settings: "settings",
};

/** Collapsed rail uses the 02 Lucide masters at the 16px slot inside a 32px control.
 *  Account slot follows Pen `dKNG9` / `D8XqoA` Brand/KK Mark（非 user-round）。 */
export default function SidebarIcon({ name }: { name: string }) {
  if (name === "account") {
    return (
      <span
        className="sidebar-icon sidebar-icon-account"
        data-icon="kk-mark"
        aria-hidden="true"
      >
        <BrandLogo variant="app" className="sidebar-kk-mark" />
      </span>
    );
  }
  const icon = ICONS[name] ?? "circle-help";
  return (
    <span
      className={`sidebar-icon sidebar-icon-${name}`}
      data-icon={icon}
      aria-hidden="true"
    >
      <UiIcon name={icon} size={16} />
    </span>
  );
}
