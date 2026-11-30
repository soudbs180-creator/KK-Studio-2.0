import { useRef, useState } from "react";
import UiIcon from "./UiIcon";
import { useDismissible } from "./useDismissible";
import type { ProjectLibraryActions } from "../features/projects/index.ts";

export type LocalWorkspaceOpenMode = "directory" | "archive" | "known";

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
  const [importOpen, setImportOpen] = useState(false);
  const importArea = useRef<HTMLDivElement>(null);
  const importTrigger = useRef<HTMLButtonElement>(null);
  useDismissible(
    importOpen,
    importArea,
    () => setImportOpen(false),
    importTrigger,
  );
  const nativeDisabled = !onOpenLocalWorkspace || busy;
  function choose(action: () => void) {
    setImportOpen(false);
    importTrigger.current?.focus({ preventScroll: true });
    action();
  }
  return (
    <div className="project-library-actions" aria-label="项目资源操作">
      <button
        type="button"
        className="project-library-action"
        aria-label="新建文件夹"
        data-kk-action="projects.create-group"
        disabled={!actions?.canEdit}
        title={!actions?.canEdit ? "项目存储尚未就绪" : undefined}
        onClick={() => actions?.onCreateGroup()}
      >
        <UiIcon name="folder-plus" size={24} />
        <strong>新建文件夹</strong>
      </button>
      <div className="project-library-import" ref={importArea}>
        <button
          type="button"
          className="project-library-action"
          data-kk-action="projects.import"
          ref={importTrigger}
          aria-expanded={importOpen}
          onClick={() => setImportOpen((open) => !open)}
        >
          <UiIcon name="upload" size={24} />
          <span>
            <strong>导入项目…</strong>
            {busy && <small role="status">正在读取项目…</small>}
          </span>
        </button>
        {importOpen && (
          <div
            className="project-library-import-options"
            role="group"
            aria-label="导入方式"
          >
            <button
              type="button"
              className="ui-button"
              disabled={uploading}
              onClick={() => choose(onUpload)}
            >
              上传文件
            </button>
            <button
              type="button"
              className="ui-button"
              disabled={nativeDisabled}
              onClick={() => choose(() => onOpenLocalWorkspace?.("directory"))}
            >
              打开本地项目
            </button>
            <button
              type="button"
              className="ui-button"
              disabled={nativeDisabled}
              onClick={() => choose(() => onOpenLocalWorkspace?.("archive"))}
            >
              导入 MiniMax 导出包
            </button>
            {!onOpenLocalWorkspace && (
              <small>本地项目和 MiniMax 工程包请在桌面客户端打开。</small>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
