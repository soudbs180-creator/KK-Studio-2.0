import type { CreationProject } from "../features/creation/index.ts";
import type { ProjectLibraryActions } from "../features/projects/index.ts";
import SidebarProjectEntry from "./SidebarProjectEntry";
import UiIcon from "./UiIcon";

type ProjectGroups = ProjectLibraryActions["groups"];

function activityLabel(timestamp: number) {
  const updated = new Date(timestamp);
  if (!Number.isFinite(updated.getTime())) return undefined;
  const now = new Date();
  const minutes = Math.floor((now.getTime() - timestamp) / 60_000);
  if (minutes >= 0 && minutes < 60)
    return minutes === 0 ? "刚刚" : `${minutes} 分钟前`;
  if (now.toDateString() === updated.toDateString()) return "今天";
  const days = Math.floor(
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
      Date.UTC(updated.getFullYear(), updated.getMonth(), updated.getDate())) /
      86_400_000,
  );
  if (days === 1) return "昨天";
  if (days > 1 && days < 7) return `${days} 天前`;
  return updated.toLocaleDateString("zh-CN");
}

export function ProjectLibraryFolderShortcuts({
  groups,
  projects,
  selectedId,
  onSelect,
}: {
  groups: ProjectGroups;
  projects: CreationProject[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div
      className="project-library-folder-shortcuts"
      role="group"
      aria-label="项目文件夹"
      data-pencil-node="i4NfMt"
    >
      {groups.map((group) => {
        const members = projects.filter(
          (project) => project.groupId === group.id,
        );
        const latest = members.reduce(
          (time, project) => Math.max(time, project.updatedAt),
          0,
        );
        return (
          <button
            type="button"
            className="project-library-folder-shortcut"
            aria-pressed={selectedId === group.id}
            data-kk-action="projects.filter-group"
            key={group.id}
            onClick={() => onSelect(selectedId === group.id ? "all" : group.id)}
          >
            <UiIcon name="folder" size={24} />
            <span>
              <strong>{group.name}</strong>
              <small>
                {members.length} 个项目
                {latest > 0 && ` · ${activityLabel(latest)}`}
              </small>
            </span>
            <UiIcon name="chevron-right" size={16} />
          </button>
        );
      })}
    </div>
  );
}

export function ProjectLibraryCard({
  project,
  actions,
  groups,
  onOpen,
}: {
  project: CreationProject;
  actions?: ProjectLibraryActions;
  groups: ProjectGroups;
  onOpen: (id: string) => void;
}) {
  const cover = project.items
    .filter((item) => item.kind === "image")
    .map((item) => item.result?.src || item.preview)
    .find((url) => typeof url === "string" && url.trim());
  const active = project.tasks.filter(
    (task) => task.status === "running" || task.status === "queued",
  ).length;
  const videos = project.items.filter((item) => item.kind === "video").length;
  const metadata = [
    `${project.items.length} 节点`,
    videos ? `${videos} 视频` : project.providerName,
    activityLabel(project.updatedAt),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div
      className="project-library-card"
      data-project-id={project.id}
      data-pencil-node="GqOFZ"
    >
      <button
        type="button"
        className="project-library-preview"
        aria-label={`打开编辑 ${project.name}`}
        data-kk-action="projects.open"
        onClick={() => onOpen(project.id)}
      >
        {cover ? (
          <img className="project-library-cover" src={cover} alt="" />
        ) : (
          <UiIcon name="image" size={24} />
        )}
      </button>
      <div className="project-library-card-info">
        <SidebarProjectEntry
          visible
          selected={false}
          defaultTitle={project.name}
          showThumbnail={false}
          canEditProject={actions?.canEdit ?? false}
          moveTargets={groups.map(({ id, name }) => ({ id, title: name }))}
          onNavigate={() => onOpen(project.id)}
          onRename={(name) => actions?.onRename(project.id, name)}
          onDelete={() => actions?.onTrash(project.id)}
          deleteDisabledReason={actions?.trashDisabledReason(project.id)}
          onMoveToFolder={(id) => actions?.onMove(project.id, id || undefined)}
          onMoveNewFolder={() =>
            actions?.onCreateGroup(project.name, project.id)
          }
        />
        <div className="project-library-meta">
          <span title={metadata}>{metadata}</span>
          <span className="project-library-badge" data-running={active > 0}>
            {active > 0 ? `生成中 (${active})` : "本地项目"}
          </span>
        </div>
      </div>
    </div>
  );
}
