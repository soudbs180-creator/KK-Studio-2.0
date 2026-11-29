import { useEffect, useState } from "react";
import UiIcon from "./UiIcon";
import { InlineSelect } from "./ui";
import type { CreationProject } from "../features/creation/index.ts";
import {
  type ProjectLibraryActions,
  paginateProjectTrash,
  sidebarProjectItem,
} from "../features/projects/index.ts";
import SidebarProjectEntry from "./SidebarProjectEntry";
import useProjectLibraryFiles from "./useProjectLibraryFiles";
import LocalWorkspaceCard, { type LocalWorkspace } from "./LocalWorkspaceCard";
import ProjectLibraryLocalActions, {
  type LocalWorkspaceOpenMode,
} from "./ProjectLibraryLocalActions";
export default function ProjectLibraryContent({
  projects,
  actions,
  search,
  trash,
  onOpen,
  localWorkspaces = [],
  onOpenLocalWorkspace,
  localWorkspacesBusy = false,
  localWorkspacesError = "",
}: {
  projects: CreationProject[];
  actions?: ProjectLibraryActions;
  search: string;
  trash: boolean;
  onOpen: (id: string) => void;
  localWorkspaces?: LocalWorkspace[];
  onOpenLocalWorkspace?: (
    mode?: LocalWorkspaceOpenMode,
    knownPath?: string,
  ) => void;
  localWorkspacesBusy?: boolean;
  localWorkspacesError?: string;
}) {
  const [requestedPage, setRequestedPage] = useState(1);
  const { picker, files, fileError, uploading, upload, download } =
    useProjectLibraryFiles(trash);
  useEffect(() => setRequestedPage(1), [search, trash]);
  const [groupId, setGroupId] = useState("all");
  const groups =
    actions?.groups.filter((group) => group.deletedAt === undefined) ?? [];
  const selectedGroup = groups.find((group) => group.id === groupId);
  const visibleFiles =
    trash || selectedGroup
      ? []
      : files.filter((file) => file.name.toLowerCase().includes(search));
  const [groupDraft, setGroupDraft] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const groupName =
    groupDraft?.id === selectedGroup?.id
      ? (groupDraft?.name ?? "")
      : (selectedGroup?.name ?? "");
  useEffect(() => {
    if (groupId !== "all" && groupId !== "ungrouped" && !selectedGroup)
      setGroupId("all");
  }, [groupId, selectedGroup]);
  const visible = projects.filter(
    (project) =>
      (project.trashedAt !== undefined) === trash &&
      `${project.name}${project.prompt}`.toLowerCase().includes(search) &&
      (trash ||
        groupId === "all" ||
        (groupId === "ungrouped"
          ? !project.groupId
          : project.groupId === groupId)),
  );
  const projectPage = paginateProjectTrash(visible, { page: requestedPage });
  useEffect(() => {
    if (trash && requestedPage > projectPage.page)
      setRequestedPage(projectPage.page);
  }, [trash, requestedPage, projectPage.page]);
  const visibleWorkspaces = trash
    ? []
    : localWorkspaces.filter((workspace) =>
        `${workspace.name}${workspace.path}`.toLowerCase().includes(search),
      );
  return (
    <div className="project-library-content">
      {!trash && (
        <>
          <ProjectLibraryLocalActions
            onUpload={() => picker.current?.click()}
            uploading={uploading}
            actions={actions}
            busy={localWorkspacesBusy}
            onOpenLocalWorkspace={onOpenLocalWorkspace}
          />
          <input
            hidden
            ref={picker}
            type="file"
            multiple
            aria-label="选择上传文件"
            onChange={(event) => {
              const batch = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = "";
              if (batch.length) {
                setGroupId("all");
                void upload(batch);
              }
            }}
          />
          {fileError && <p role="alert">{fileError}</p>}
          {uploading && <p role="status">正在保存文件…</p>}
          {actions?.groups
            .filter((group) => group.deletedAt !== undefined)
            .map((group) => (
              <button
                key={group.id}
                className="ui-capsule"
                disabled={!actions.canEdit}
                onClick={() => actions.onRestoreGroup(group.id)}
              >
                恢复项目文件夹：{group.name}
              </button>
            ))}
        </>
      )}
      <div className="project-library-group-controls">
        <label>
          项目分组{" "}
          <InlineSelect
            label="筛选项目分组"
            value={groupId}
            options={[
              { value: "all", label: "全部项目" },
              { value: "ungrouped", label: "未分组" },
              ...groups.map((group) => ({
                value: group.id,
                label: group.name,
              })),
            ]}
            onChange={(next) => {
              setGroupId(next);
              setGroupDraft(null);
            }}
          />
        </label>
        {selectedGroup && !trash && (
          <>
            <input
              aria-label="项目组名称"
              maxLength={120}
              value={groupName}
              disabled={!actions?.canEdit}
              onChange={(event) =>
                setGroupDraft({
                  id: selectedGroup.id,
                  name: event.target.value,
                })
              }
            />
            <button
              className="ui-capsule"
              disabled={!actions?.canEdit || !groupName.trim()}
              onClick={() => {
                actions?.onRenameGroup(selectedGroup.id, groupName);
                setGroupDraft(null);
              }}
            >
              保存分组名称
            </button>
            <button
              className="ui-capsule"
              disabled={!actions?.canEdit}
              title="仅解除分组，项目和素材会保留"
              onClick={() => actions?.onDeleteGroup(selectedGroup.id)}
            >
              删除项目组
            </button>
          </>
        )}
      </div>
      {visibleFiles.length > 0 && (
        <div className="project-file-grid" aria-label="已上传文件">
          {visibleFiles.map((file) => (
            <button
              type="button"
              data-pencil-node="QdLdX"
              className="project-file-tile"
              key={JSON.stringify([file.id, file.name])}
              aria-label={`下载 ${file.name}`}
              title={file.name}
              onClick={() => void download(file)}
            >
              <span>
                <UiIcon name="file-text" size={24} />
              </span>
              <strong>{file.name}</strong>
            </button>
          ))}
        </div>
      )}
      <div className="project-grid">
        {visibleWorkspaces.map((workspace) => (
          <LocalWorkspaceCard
            key={workspace.path}
            workspace={workspace}
            busy={localWorkspacesBusy}
            onOpen={(path) => onOpenLocalWorkspace?.("known", path)}
          />
        ))}
        {(trash ? projectPage.items : visible).map((project) => (
          <div
            className="project-library-card"
            key={project.id}
            data-project-id={project.id}
          >
            <button
              type="button"
              className="project-library-preview"
              aria-label={`打开编辑 ${project.name}`}
              disabled={trash}
              onClick={() => onOpen(project.id)}
            >
              <span className="catalog-folder-mark">▱</span>
            </button>
            <SidebarProjectEntry
              visible
              selected={false}
              defaultTitle={project.name}
              visual={sidebarProjectItem(project).visual}
              canEditProject={actions?.canEdit ?? false}
              trashed={trash}
              moveTargets={groups.map((group) => ({
                id: group.id,
                title: group.name,
              }))}
              onNavigate={() => onOpen(project.id)}
              onRename={(name) => actions?.onRename(project.id, name)}
              onDelete={() => actions?.onTrash(project.id)}
              deleteDisabledReason={actions?.trashDisabledReason(project.id)}
              onRestore={() => actions?.onRestore(project.id)}
              onMoveToFolder={(id) =>
                actions?.onMove(project.id, id || undefined)
              }
              onMoveNewFolder={() =>
                actions?.onCreateGroup(project.name, project.id)
              }
            />
            <span>
              {new Date(project.updatedAt).toLocaleDateString("zh-CN")} ·{" "}
              {trash ? "回收站" : "本地项目"} · {project.items.length}{" "}
              个画布节点
            </span>
          </div>
        ))}
      </div>
      {trash && projectPage.pageCount > 1 && (
        <nav className="project-library-actions" aria-label="回收站分页">
          <button
            type="button"
            className="ui-capsule"
            disabled={projectPage.page === 1}
            onClick={() => setRequestedPage(projectPage.page - 1)}
          >
            上一页
          </button>
          <span aria-live="polite">
            第 {projectPage.page} / {projectPage.pageCount} 页
          </span>
          <button
            type="button"
            className="ui-capsule"
            disabled={projectPage.page === projectPage.pageCount}
            onClick={() => setRequestedPage(projectPage.page + 1)}
          >
            下一页
          </button>
        </nav>
      )}
      {(localWorkspacesBusy || localWorkspacesError) && (
        <p role={localWorkspacesError ? "alert" : "status"}>
          {localWorkspacesError || "正在读取本地项目…"}
        </p>
      )}
      {!visible.length && !visibleWorkspaces.length && !visibleFiles.length && (
        <div className="catalog-empty" role="status">
          <span className="catalog-empty-mark" aria-hidden="true">
            <UiIcon name="folder" size={24} />
          </span>
          <p>
            {search
              ? "没有找到匹配的项目"
              : trash
                ? "回收站为空，移入的项目会在这里显示。"
                : "还没有本地项目，点击“新建项目”开始创作。"}
          </p>
        </div>
      )}
    </div>
  );
}
