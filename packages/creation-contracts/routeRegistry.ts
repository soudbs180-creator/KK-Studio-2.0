/** Paths in the shared shell are internal navigation paths; Expo owns URL matching. */
export const ROUTES = {
  landing: { path: "/", title: "首页", shell: "page", mobile: true },
  workspace: {
    path: "/workspace",
    title: "工作台",
    shell: "page",
    mobile: true,
  },
  projects: {
    path: "/projects",
    title: "项目库",
    shell: "page",
    mobile: true,
    load: "projects",
  },
  skills: {
    path: "/skills",
    title: "扩展",
    shell: "page",
    mobile: true,
    load: "skills",
  },
  search: {
    path: "/search",
    title: "搜索",
    shell: "modal",
    mobile: true,
    load: "search",
  },
  prompts: {
    path: "/prompts",
    title: "提示词库",
    shell: "modal",
    load: "prompts",
  },
  settings: {
    path: "/settings",
    title: "设置",
    shell: "modal",
    mobile: true,
    load: "settings",
  },
  assets: {
    path: "/assets",
    title: "资产管理",
    shell: "modal",
    mobile: true,
    load: "assets",
  },
  shortcuts: {
    path: "/shortcuts",
    title: "快捷按键",
    shell: "modal",
    load: "shortcuts",
  },
  tasks: {
    path: "/tasks",
    title: "任务列表",
    shell: "modal",
    mobile: true,
    load: "tasks",
  },
  help: { path: "/help", title: "使用说明", shell: "modal", load: "help" },
  storyboard: { path: "/storyboard", title: "分镜工作流", shell: "modal" },
  chat: {
    path: "/chat",
    title: "聊天",
    shell: "action",
    requires: "projectOrCreate",
  },
  "new-project": { path: "/new-project", title: "新建项目", shell: "action" },
  likes: {
    path: "/likes",
    title: "点赞",
    shell: "action",
    requires: "projectOrCreate",
  },
  tags: {
    path: "/tags",
    title: "标签",
    shell: "action",
    requires: "projectOrCreate",
  },
  login: { path: "/login", title: "登录", mobile: true, requires: "signedOut" },
  "link-error": {
    path: "/link-error",
    title: "链接不可用",
    mobile: true,
    requires: "public",
  },
  history: { path: "/history", title: "历史", mobile: true },
  "first-connect": { path: "/first-connect", title: "首次连接", mobile: true },
  connections: { path: "/connections", title: "连接", mobile: true },
  comfy: { path: "/comfy", title: "本机工作流", mobile: true },
  library: { path: "/library", title: "资源库", mobile: true },
  "library-new": { path: "/library/new", title: "新建资源", mobile: true },
  "library-item": {
    path: "/library/[id]",
    title: "资源",
    mobile: true,
    owns: "library",
  },
  "library-edit": {
    path: "/library/[id]/edit",
    title: "编辑资源",
    mobile: true,
    owns: "library",
  },
  messages: { path: "/messages", title: "消息", mobile: true },
  "message-detail": {
    path: "/messages/[id]",
    title: "消息详情",
    mobile: true,
    owns: "messages",
  },
  "project-detail": {
    path: "/projects/[id]",
    title: "项目详情",
    mobile: true,
    owns: "projects",
  },
  "project-proposals": {
    path: "/proposals/[id]",
    title: "项目提案",
    mobile: true,
    owns: "projects",
  },
  "task-detail": {
    path: "/tasks/[id]",
    title: "任务详情",
    mobile: true,
    owns: "tasks",
  },
  "asset-detail": {
    path: "/materials/[id]",
    title: "素材详情",
    mobile: true,
    owns: "assets",
  },
  "asset-edit": {
    path: "/materials/[id]/edit",
    title: "编辑素材",
    mobile: true,
    owns: "assets",
  },
  "connection-detail": {
    path: "/connections/[id]",
    title: "连接详情",
    mobile: true,
    owns: "connections",
  },
  "comfy-connection": {
    path: "/comfy/[id]",
    title: "工作流连接",
    mobile: true,
    owns: "connections",
  },
  "comfy-task": {
    path: "/comfy/tasks/[id]",
    title: "工作流任务",
    mobile: true,
    owns: "tasks",
  },
} as const;

export type RouteId = keyof typeof ROUTES;
export type ShellLoadId = Extract<
  (typeof ROUTES)[RouteId],
  { load: string }
>["load"];
export type Route = Readonly<{
  path: string;
  title: string;
  shell?: "page" | "modal" | "action";
  mobile?: true;
  load?: ShellLoadId;
  requires?: "projectOrCreate" | "signedOut" | "public";
  owns?:
    "tasks" | "assets" | "connections" | "library" | "messages" | "projects";
}>;
export const ROUTE_ENTRIES = Object.entries<Route>(ROUTES) as [
  RouteId,
  Route,
][];

/** Keys are the persisted/build-time flag IDs. Null entries are reserved flags. */
export const FEATURE_ENTRIES = {
  accountLocal: { enabled: true, entry: "settings/account" },
  creditsLocal: { enabled: true, entry: "settings/usage" },
  accountCloud: { enabled: false, entry: "settings/account/cloud" },
  creditsCloud: { enabled: false, entry: "settings/usage/cloud" },
  cloudSyncCopy: { enabled: false, entry: null },
  skillsOnlineCatalog: { enabled: false, entry: null },
  connectorRemote: { enabled: false, entry: null },
  taskWorkbenchPlanner: { enabled: true, entry: "tasks/plan" },
  kvisVisualInputs: { enabled: false, entry: "tasks/visual-inputs" },
  taskWorkbenchExport: { enabled: false, entry: "tasks/export" },
  taskWorkbenchShare: { enabled: false, entry: "tasks/export/share" },
  platformQuotaMode: { enabled: false, entry: null },
} as const;

export type FeatureFlagId = keyof typeof FEATURE_ENTRIES;
export type FeatureEntryId = NonNullable<
  (typeof FEATURE_ENTRIES)[FeatureFlagId]["entry"]
>;
