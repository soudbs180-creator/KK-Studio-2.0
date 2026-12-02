import { useEffect, useState } from "react";
import UiIcon from "./UiIcon";
import { InlineSelect } from "./ui";
import type { CreationProject } from "../features/creation/index.ts";
import type { ProjectLibraryActions } from "../features/projects/index.ts";
import {
  ProjectLibraryCard,
  ProjectLibraryFolderShortcuts,
} from "./ProjectLibraryCards";
import useProjectLibraryFiles from "./useProjectLibraryFiles";
import LocalWorkspaceCard, { type LocalWorkspace } from "./LocalWorkspaceCard";
import ProjectLibraryLocalActions, {
  type LocalWorkspaceOpenMode,
} from "./ProjectLibraryLocalActions";
export default function ProjectLibraryContent({
  projects,
  actions,
  search,
  onOpen,
  localWorkspaces = [],
  onOpenLocalWorkspace,
  localWorkspacesBusy = false,
  localWorkspacesError = "",
}: {
  projects: CreationProject[];
  actions?: ProjectLibraryActions;
  search: string;
  onOpen: (id: string) => void;
  localWorkspaces?: LocalWorkspace[];
  onOpenLocalWorkspace?: (
    mode?: LocalWorkspaceOpenMode,
    knownPath?: string,
  ) => void;
  localWorkspacesBusy?: boolean;
  localWorkspacesError?: string;
}) {
  const { picker, files, fileError, uploading, upload, download } =
    useProjectLibraryFiles();
  const [groupId, setGroupId] = useState("all");
  const groups =
    actions?.groups.filter((group) => group.deletedAt === undefined) ?? [];
  const selectedGroup = groups.find((group) => group.id === groupId);
  const visibleFiles = selectedGroup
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
  const active = projects.filter((project) => project.trashedAt === undefined);
  const visible = active
    .filter(
      (project) =>
        `${project.name}${project.prompt}`.toLowerCase().includes(search) &&
        (groupId === "all" ||
          (groupId === "ungrouped"
            ? !project.groupId
            : project.groupId === groupId)),
    )
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const visibleWorkspaces = selectedGroup
    ? []
    : localWorkspaces.filter((workspace) =>
        `${workspace.name}${workspace.path}`.toLowerCase().includes(search),
      );
  function selectGroup(id: string) {
    setGroupId(id);
    setGroupDraft(null);
  }
  return (
    <div className="project-library-content">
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
            onChange={selectGroup}
          />
        </label>
        {selectedGroup && (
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
      {groups.length > 0 && (
        <ProjectLibraryFolderShortcuts
          groups={groups}
          projects={active}
          selectedId={groupId}
          onSelect={selectGroup}
        />
      )}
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
      {visible.length > 0 && (
        <section
          className="project-library-recent"
          aria-labelledby="project-library-recent-title"
        >
          <div
            className="project-library-recent-heading"
            data-pencil-node="HPQ9p"
          >
            <h2 id="project-library-recent-title">
              最近活跃画布（点击直接进入上次视口）
            </h2>
            <span>按最近编辑排序 · 共 {visible.length} 个本地项目</span>
          </div>
          <div className="project-grid" data-pencil-node="l1eFi">
            {visible.map((project) => (
              <ProjectLibraryCard
                key={project.id}
                project={project}
                actions={actions}
                groups={groups}
                onOpen={onOpen}
              />
            ))}
          </div>
        </section>
      )}
      {visibleWorkspaces.length > 0 && (
        <section className="project-library-recent" aria-label="本地工程">
          <div className="project-library-recent-heading">
            <h2>本地工程</h2>
          </div>
          <div className="project-grid">
            {visibleWorkspaces.map((workspace) => (
              <LocalWorkspaceCard
                key={workspace.path}
                workspace={workspace}
                busy={localWorkspacesBusy}
                onOpen={(path) => onOpenLocalWorkspace?.("known", path)}
              />
            ))}
          </div>
        </section>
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
              : "还没有本地项目，点击“新建项目”开始创作。"}
          </p>
        </div>
      )}
    </div>
  );
}
