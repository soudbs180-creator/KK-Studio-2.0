import UiIcon from "./UiIcon";
import type { ProjectLibraryActions } from "../features/projects/index.ts";

export type LocalWorkspaceOpenMode = "directory" | "archive" | "known";

/**
 * Native project-library actions. Replaces the old add-on "继续已有 MiniMax
 * 项目" fold on the start page: local workspaces open into the same project
 * grid, and MiniMax export packages stay reachable as a direct action.
 */
export default function ProjectLibraryLocalActions({
  actions,
  busy,
  onOpenLocalWorkspace,
  onUpload,
  uploading,
}: {
  actions?: ProjectLibraryActions;
  busy: boolean;
  onUpload: () => void;
  uploading: boolean;
  onOpenLocalWorkspace?: (
    mode?: LocalWorkspaceOpenMode,
    knownPath?: string,
  ) => void;
}) {
  return (
    <>
      <div className="project-library-actions" aria-label="项目资源操作">
        <button
          type="button"
          className="project-library-action"
          aria-label="新建文件夹"
          disabled={!actions?.canEdit}
          title={!actions?.canEdit ? "项目存储尚未就绪" : undefined}
          onClick={() => actions?.onCreateGroup()}
        >
          <UiIcon name="folder-plus" size={24} />
          <strong>新建文件夹</strong>
        </button>
        <button
          type="button"
          className="project-library-action"
          aria-label="上传文件"
          disabled={uploading}
          onClick={onUpload}
        >
          <UiIcon name="upload" size={24} />
          <strong>上传文件</strong>
        </button>
        <button
          type="button"
          className="project-library-action"
          aria-label="打开本地项目"
          disabled={!onOpenLocalWorkspace || busy}
          onClick={() => onOpenLocalWorkspace?.()}
        >
          <UiIcon name="folder-open" size={24} />
          <span>
            <strong>打开本地项目</strong>
            {busy && <small role="status">正在读取项目…</small>}
          </span>
        </button>
        <button
          type="button"
          className="project-library-action"
          disabled={!onOpenLocalWorkspace || busy}
          title="从 MiniMax 导出的工程包继续编辑"
          onClick={() => onOpenLocalWorkspace?.("archive")}
        >
          <UiIcon name="archive" size={24} />
          <strong>导入 MiniMax 导出包</strong>
        </button>
      </div>
    </>
  );
}
