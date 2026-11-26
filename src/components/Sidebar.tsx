import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useDismissible } from "./useDismissible";
import SidebarProjectGroups from "./SidebarProjectGroups";
import AccountPopup from "./AccountPopup";
import SidebarIcon from "./SidebarIcon";
import SidebarNavigation from "./SidebarNavigation";
import BrandLogo from "./BrandLogo";
import { useHiddenControlFocus } from "./useHiddenControlFocus";
import type { CreationProject } from "../features/creation/index.ts";
import type { ProjectLibraryActions } from "../features/projects/index.ts";
import {
  getLocalAccountProvider,
  LOCAL_ACCOUNT_CHANGED_EVENT,
  type AccountProfile,
} from "../features/account/index.ts";

function resolveSidebarPencilNode(collapsed: boolean): string {
  return collapsed ? "x4PpLL" : "k0DyO";
}

export default function Sidebar({
  active,
  onNavigate,
  collapsed,
  narrow,
  phone = false,
  onCollapse,
  projects,
  activeProjectId,
  canEditProjects,
  onCreateProject,
  onOpenProject,
  projectActions,
  onOpenLocalProject,
  localProjectsAvailable = false,
}: {
  active: string;
  onNavigate: (id: string) => void;
  collapsed: boolean;
  narrow: boolean;
  phone?: boolean;
  onCollapse: () => void;
  projects: CreationProject[];
  activeProjectId: string | null;
  canEditProjects: boolean;
  onCreateProject: () => string;
  onOpenProject: (id: string) => void;
  projectActions: ProjectLibraryActions;
  onOpenLocalProject?: () => void;
  localProjectsAvailable?: boolean;
}) {
  const [menu, setMenu] = useState<"account" | "projects" | null>(null);
  const [profile, setProfile] = useState<AccountProfile>(() =>
    getLocalAccountProvider().getProfile(),
  );
  const account = menu === "account";
  const projectMenuOpen = menu === "projects";
  const root = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const accountTrigger = useRef<HTMLButtonElement>(null);
  const accountPopup = useRef<HTMLDivElement>(null);
  const projectMenu = useRef<HTMLDivElement>(null);
  const projectFilterTrigger = useRef<HTMLButtonElement>(null);
  const restoreHiddenFocus = useHiddenControlFocus(root, (previous) =>
    previous.matches(".sidebar-search") && phone
      ? document.querySelector<HTMLButtonElement>(".mobile-search")
      : phone
        ? (accountTrigger.current ?? toggle.current)
        : toggle.current,
  );
  useEffect(() => {
    const refresh = () => setProfile(getLocalAccountProvider().getProfile());
    refresh();
    window.addEventListener(LOCAL_ACCOUNT_CHANGED_EVENT, refresh);
    return () =>
      window.removeEventListener(LOCAL_ACCOUNT_CHANGED_EVENT, refresh);
  }, []);
  useLayoutEffect(() => {
    if (collapsed)
      setMenu((current) => (phone || current === "projects" ? null : current));
    if (collapsed) restoreHiddenFocus();
  }, [collapsed, phone, restoreHiddenFocus]);
  function navigate(id: string): void {
    setMenu(null);
    onNavigate(id);
    if (
      narrow &&
      !collapsed &&
      [
        "landing",
        "projects",
        "skills",
        "comfyui",
        "workspace",
        "chat",
        "assets",
        "tasks",
      ].includes(id)
    )
      onCollapse();
  }
  useDismissible(
    menu !== null,
    account ? accountPopup : projectMenu,
    () => setMenu(null),
    account ? accountTrigger : projectFilterTrigger,
  );
  useDismissible(
    narrow && !collapsed && menu === null,
    root,
    () => {
      if (!document.querySelector("dialog[open]")) onCollapse();
    },
    toggle,
  );
  return (
    <aside
      ref={root}
      aria-label="工作台侧栏"
      data-pencil-node={resolveSidebarPencilNode(collapsed)}
      className={`sidebar ${collapsed ? "is-collapsed" : ""} ${narrow ? "is-narrow" : ""}`}
    >
      <div className="brand" data-pencil-node="HYmm4">
        <span className="logo">
          <BrandLogo />
        </span>
        <strong>KK Design</strong>
        <button
          className="sidebar-search sidebar-control"
          aria-label="搜索"
          aria-keyshortcuts="Control+K Meta+K"
          title="搜索（Ctrl / ⌘ + K）"
          onClick={() => navigate("search")}
        >
          <SidebarIcon name="search" />
        </button>
        <button
          ref={toggle}
          className="sidebar-toggle sidebar-control"
          aria-label={collapsed ? "展开侧边栏" : "收起侧边栏"}
          aria-expanded={!collapsed}
          title={collapsed ? "展开侧边栏" : "收起侧边栏"}
          onClick={onCollapse}
        >
          <SidebarIcon name={collapsed ? "expand" : "toggle"} />
        </button>
      </div>
      <SidebarNavigation
        active={active}
        compactLabels={phone && collapsed}
        onNavigate={navigate}
        phone={phone}
      />
      <SidebarProjectGroups
        collapsed={collapsed}
        projects={projects}
        activeProjectId={activeProjectId}
        canEditProjects={canEditProjects}
        projectMenuOpen={projectMenuOpen}
        menuRef={projectMenu}
        filterTriggerRef={projectFilterTrigger}
        onToggleProjectMenu={() => setMenu(projectMenuOpen ? null : "projects")}
        onCloseMenu={() => setMenu(null)}
        onNavigate={navigate}
        onCreateProject={onCreateProject}
        onOpenProject={(id) => {
          setMenu(null);
          onOpenProject(id);
          if (narrow && !collapsed) onCollapse();
        }}
        projectActions={projectActions}
        onOpenLocalProject={onOpenLocalProject}
        localProjectsAvailable={localProjectsAvailable}
      />
      {account && (
        <AccountPopup
          popupRef={accountPopup}
          profile={profile}
          onOpenSettings={(section = "general") => {
            accountTrigger.current?.focus({ preventScroll: true });
            navigate(`settings/${section}`);
          }}
        />
      )}
      <div className="account-row" data-pencil-node="dKNG9">
        <button
          ref={accountTrigger}
          className="sidebar-account sidebar-control"
          aria-label={`${profile.displayName}，本地登录`}
          aria-expanded={account}
          onClick={() => setMenu(account ? null : "account")}
        >
          <span className="logo" aria-hidden="true">
            {profile.avatarInitials || <BrandLogo variant="sidebarAccount" />}
          </span>
          <span
            className="account-name"
            title={`${profile.displayName} · 本地登录`}
          >
            {profile.displayName} · 本地登录
          </span>
        </button>
        <button
          className="sidebar-settings"
          aria-label="打开设置"
          onClick={() => navigate("settings")}
        >
          <SidebarIcon name="settings" />
        </button>
      </div>
    </aside>
  );
}
