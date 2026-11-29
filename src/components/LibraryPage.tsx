import { useId, useMemo, useRef, useState } from "react";
import { SlidingPillIndicator } from "./ui/SlidingPillIndicator";
import UiIcon from "./UiIcon";
import CatalogPageBody from "./CatalogPageBody";
import type { CreationProject } from "../features/creation/index.ts";
import type { ProjectLibraryActions } from "../features/projects/index.ts";
import CatalogTutorial from "./CatalogTutorial";
import { type WorkflowRecord } from "../features/comfyui/index.ts";
import { downloadWorkflow } from "./WorkflowImportButton";
import { selectPageTemplate } from "../domain/pageTemplates";
import CatalogPageHeader from "./CatalogPageHeader";

import { SKILLS, WORKFLOWS } from "./libraryCatalogSamples";

type CatalogView = "projects" | "skills" | "comfyui";

function catalogShellPencilNode(view: CatalogView): string | undefined {
  return view === "projects" ? "ZxblT" : undefined;
}

function catalogTabPencilNode(selected: boolean): string {
  return selected ? "iQUSy" : "Ayeju";
}

function pageMeta(view: CatalogView) {
  if (view === "projects")
    return {
      title: "项目库",
      subtitle: "整理创作页面、管理项目资产，集中呈现项目内容",
      primary: "新建项目",
      secondary: "查看教程",
    };
  if (view === "skills")
    return {
      title: "Skill",
      subtitle: "发现、安装并管理 Skill，扩展 KK Design 的创作能力",
      primary: "通过 KK Design 创建",
      secondary: "安装 Skill",
    };
  return {
    title: "ComfyUI 工作流",
    subtitle: "支持本地部署，可手动运行，也可由 Agent 调用",
    primary: "导入/新建工作流",
    secondary: "探索开源",
  };
}

export default function LibraryPage({
  view,
  onOpen,
  projects = [],
  projectActions,
  onOpenProject,
  children,
  localWorkflows = [],
  onSaveWorkflow,
  onDeleteWorkflow,
  onRunWorkflow,
  localWorkspaces = [],
  onOpenLocalWorkspace,
  localWorkspacesBusy = false,
  localWorkspacesError = "",
}: {
  children?: React.ReactNode;
  view: CatalogView;
  onOpen: (id: string) => void;
  projects?: CreationProject[];
  projectActions?: ProjectLibraryActions;
  onOpenProject?: (id: string) => void;
  localWorkspaces?: Array<{
    name: string;
    path: string;
    updatedAt?: number;
    cover?: string;
  }>;
  onOpenLocalWorkspace?: (
    mode?: "directory" | "archive" | "known",
    knownPath?: string,
  ) => void;
  localWorkspacesBusy?: boolean;
  localWorkspacesError?: string;
  localWorkflows?: readonly WorkflowRecord[];
  onSaveWorkflow?: (workflow: WorkflowRecord) => void;
  onDeleteWorkflow?: (workflow: WorkflowRecord) => void;
  onRunWorkflow?: (workflow: WorkflowRecord) => void;
}) {
  const [query, setQuery] = useState("");
  const [projectQueries, setProjectQueries] = useState<Record<string, string>>(
    {},
  );
  const tabGroupId = useId();
  const titleTabs = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState(
    view === "projects"
      ? "本地项目"
      : view === "skills"
        ? "Skill"
        : "精选工作流",
  );
  const [category, setCategory] = useState("全部");
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [status, setStatus] = useState("");
  const meta = pageMeta(view);
  const template = selectPageTemplate({ workDisplay: true });
  const projectsView = view === "projects";
  const visibleQuery = projectsView ? (projectQueries[tab] ?? "") : query;
  const search = visibleQuery.trim().toLowerCase();
  const skills = useMemo(
    () =>
      SKILLS.filter(([title, description]) =>
        `${title}${description}`.toLowerCase().includes(search),
      ),
    [search],
  );
  const workflows = useMemo(
    () =>
      WORKFLOWS.filter(([title, description, tag, source]) =>
        `${title}${description}${tag}${source}`.toLowerCase().includes(search),
      ),
    [search],
  );
  const tabs =
    view === "projects"
      ? ["本地项目", "共享项目", "回收站"]
      : view === "skills"
        ? ["Skill", "我的 Skill"]
        : ["精选工作流", "我的工作流"];
  return (
    <section
      className={`catalog-page catalog-page-${view} page-template-shell page-template-${template}`}
      data-template={template}
      data-pencil-node={catalogShellPencilNode(view)}
      aria-label={meta.title}
    >
      <CatalogPageHeader
        view={view}
        meta={meta}
        onOpen={onOpen}
        onSaveWorkflow={onSaveWorkflow}
        onImport={(workflow, nodeCount) => {
          onSaveWorkflow?.(workflow);
          setStatus(
            `已导入 ${nodeCount} 个节点；请在“我的工作流”中检查后再运行。`,
          );
        }}
        onError={setStatus}
        onOpenTutorial={() => setTutorialOpen(true)}
      />
      {view !== "projects" && (
        <p className="catalog-page-status" role="status">
          {view === "skills"
            ? "Skill 目录仍是本地元数据预览；安装与执行服务由本地 Skill registry 提供。"
            : "工作流保存在当前浏览器元数据中；运行仍需配置本地 ComfyUI 连接。"}
        </p>
      )}
      {status && (
        <p className="catalog-page-status" role="status">
          {status}
        </p>
      )}
      <div className="catalog-page-rule" />
      <div className="catalog-page-toolbar">
        <div
          className="catalog-page-tabs"
          ref={titleTabs}
          role="tablist"
          aria-label={`${meta.title}分类`}
        >
          {tabs.map((item, index) => (
            <button
              key={item}
              type="button"
              role="tab"
              id={projectsView ? tabGroupId + "-tab-" + index : undefined}
              aria-controls={
                projectsView && tab === item ? tabGroupId : undefined
              }
              tabIndex={projectsView && tab !== item ? -1 : undefined}
              data-pencil-node={catalogTabPencilNode(tab === item)}
              aria-selected={tab === item}
              onClick={() => setTab(item)}
              onKeyDown={(event) => {
                if (
                  !projectsView ||
                  !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                    event.key,
                  )
                )
                  return;
                event.preventDefault();
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? tabs.length - 1
                      : (index +
                          (event.key === "ArrowLeft" ? -1 : 1) +
                          tabs.length) %
                        tabs.length;
                setTab(tabs[next]);
                const tabButtons =
                  titleTabs.current?.querySelectorAll("button");
                tabButtons?.[next]?.focus();
              }}
            >
              {item}
            </button>
          ))}
          <SlidingPillIndicator
            containerRef={titleTabs}
            activeKey={tab}
            variant={projectsView ? "pill" : "line"}
          />
        </div>
        <label className="catalog-page-search" data-pencil-node="F4kNp">
          <UiIcon name="search" size={16} />
          <input
            aria-label={`搜索${meta.title}`}
            value={visibleQuery}
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (projectsView)
                setProjectQueries((current) => ({ ...current, [tab]: next }));
              else setQuery(next);
            }}
            placeholder={`搜索${meta.title}`}
          />
        </label>
      </div>
      <CatalogPageBody
        view={view}
        localProjectSearch={projectQueries["本地项目"]?.trim().toLowerCase()}
        projectTabPanel={
          projectsView
            ? {
                id: tabGroupId,
                labelledBy: tabGroupId + "-tab-" + tabs.indexOf(tab),
              }
            : undefined
        }
        template={template}
        search={search}
        skills={skills}
        workflows={workflows}
        category={category}
        projects={projects}
        projectActions={projectActions}
        localWorkspaces={localWorkspaces}
        onOpenLocalWorkspace={onOpenLocalWorkspace}
        localWorkspacesBusy={localWorkspacesBusy}
        localWorkspacesError={localWorkspacesError}
        onCategory={setCategory}
        tab={tab}
        localWorkflows={localWorkflows}
        onOpenWorkflow={(workflow) => {
          setStatus(
            `${workflow.name} 已选中；编辑器入口将在 ComfyUI Desktop bridge 接入后开放。`,
          );
        }}
        onExportWorkflow={(workflow) => {
          downloadWorkflow(workflow);
          setStatus(`已导出 ${workflow.name} 的 API prompt JSON。`);
        }}
        onDeleteWorkflow={(workflow) => {
          onDeleteWorkflow?.(workflow);
          setStatus(`已删除本地工作流 ${workflow.name}。`);
        }}
        onRunWorkflow={(workflow) => {
          onRunWorkflow?.(workflow);
          setStatus(
            `已请求运行 ${workflow.name}；如果未连接 ComfyUI，将保持待配置状态。`,
          );
        }}
        onSelect={(label) => {
          if (view === "projects") {
            if (
              onOpenProject &&
              projects.some((project) => project.id === label)
            ) {
              onOpenProject(label);
              return;
            }
            onOpen("workspace");
            return;
          }
          setStatus(`已选择${label}。当前为本地预览，尚未连接安装或运行服务。`);
        }}
      />
      {view === "projects" && tab === "本地项目" && children}
      {tutorialOpen && (
        <CatalogTutorial
          onClose={() => setTutorialOpen(false)}
          onOpen={onOpen}
        />
      )}
    </section>
  );
}
