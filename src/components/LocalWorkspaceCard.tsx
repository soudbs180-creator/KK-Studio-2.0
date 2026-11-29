/** A discovered MiniMax/KK project shown as a native library card. */
export type LocalWorkspace = {
  name: string;
  path: string;
  updatedAt?: number;
  cover?: string;
};

export default function LocalWorkspaceCard({
  workspace,
  busy,
  onOpen,
}: {
  workspace: LocalWorkspace;
  busy: boolean;
  onOpen?: (knownPath?: string) => void;
}) {
  return (
    <div className="project-library-card" data-local-workspace={workspace.path}>
      <button
        type="button"
        className="project-library-preview"
        aria-label={`打开本地项目 ${workspace.name}`}
        title={workspace.path}
        disabled={busy || !onOpen}
        onClick={() => onOpen?.(workspace.path)}
      >
        {workspace.cover ? (
          <img className="project-library-cover" src={workspace.cover} alt="" />
        ) : (
          <span className="catalog-folder-mark">▱</span>
        )}
      </button>
      <strong>{workspace.name}</strong>
      <span>
        {workspace.updatedAt
          ? `${new Date(workspace.updatedAt).toLocaleDateString("zh-CN")} · `
          : ""}
        本地工程 · {workspace.path.split(/[\\/]/).pop()}
      </span>
    </div>
  );
}
