import { useEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { importedProjectId, type MiniMaxCanvas } from "./minimaxProject";
import SharedModels from "./SharedModels";
import SharedLocations from "./SharedLocations";
import "../../styles/minimax-projects.css";

interface Workspace {
  name: string;
  path: string;
  updatedAt?: number;
  cover?: string;
}
interface Props {
  projects: Array<{ id: string; name: string; trashedAt?: number }>;
  onImport: (
    canvas: MiniMaxCanvas,
    siblings: MiniMaxCanvas[],
    resumeId?: string,
  ) => Promise<void>;
  canSave: boolean;
}

export default function MiniMaxProjects({
  projects,
  onImport,
  canSave,
}: Props) {
  const [known, setKnown] = useState<Workspace[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [canvases, setCanvases] = useState<MiniMaxCanvas[]>([]);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [error, setError] = useState("");
  const native = isTauri();
  useEffect(() => {
    if (!native) return;
    let alive = true;
    invoke<Workspace[]>("minimax_workspaces")
      .then((rows) => {
        if (alive) setKnown(rows);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [native]);
  if (!native) return null;
  async function run(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  function select(mode: string, knownPath?: string) {
    void run(async () => {
      setCanvases([]);
      const list = await invoke<MiniMaxCanvas[]>("minimax_open", {
        mode,
        knownPath: knownPath ?? null,
        date: new Date().toISOString(),
      });
      setCanvases(list);
    });
  }
  return (
    <section className="minimax-projects" aria-label="继续已有项目">
      <button
        className="settings-action secondary"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        继续已有 MiniMax 项目{known.length ? " (" + known.length + ")" : ""}
      </button>
      {expanded && (
        <div className="minimax-project-list">
          {known.map((w) => (
            <button
              className="settings-action secondary minimax-workspace-card"
              key={w.path}
              title={w.path}
              disabled={busy}
              onClick={() => select("known", w.path)}
            >
              {w.cover && (
                <img className="minimax-workspace-cover" src={w.cover} alt="" />
              )}
              <span>
                {w.name} · {w.path.split(/[\\/]/).pop()}
              </span>
              {w.updatedAt && (
                <small>最近修改 {new Date(w.updatedAt).toLocaleString()}</small>
              )}
            </button>
          ))}
          <div className="settings-action-group">
            <button
              className="settings-action secondary"
              disabled={busy}
              onClick={() => select("directory")}
            >
              选择项目目录
            </button>
            <button
              className="settings-action secondary"
              disabled={busy}
              onClick={() => select("archive")}
            >
              选择导出包
            </button>
          </div>
          {busy && <span role="status">正在读取项目…</span>}
          <SharedModels />
          <SharedLocations />
          {error && <p role="alert">{error}</p>}
          {canvases.map((c, i) => {
            const id = importedProjectId(c);
            const prior = projects.filter(
              (p) =>
                p.id.startsWith(c.sourceId + "-") && p.trashedAt === undefined,
            );
            const exact = prior.find((p) => p.id === id);
            return (
              <section key={c.sourceId}>
                <strong>
                  {c.name}
                  {canvases.length > 1 ? " · 画布 " + (i + 1) : ""}
                </strong>
                <p>
                  {c.nodes.length} 个对象 · {c.edges.length} 条连线 ·{" "}
                  {c.chats?.length ?? 0} 个本地对话
                </p>
                {c.warnings.length > 0 && (
                  <details>
                    <summary>{c.warnings.length} 项兼容提示</summary>
                    <ul>
                      {c.warnings.map((s, n) => (
                        <li key={n}>{s}</li>
                      ))}
                    </ul>
                  </details>
                )}
                {prior.length > 0 && !exact && (
                  <p>
                    原项目已有变化。可以继续 KK 中的编辑，也可以另开新版副本。
                  </p>
                )}
                {prior.map((p) => (
                  <button
                    key={p.id}
                    className="settings-action"
                    disabled={busy}
                    onClick={() => void run(() => onImport(c, canvases, p.id))}
                  >
                    继续 {p.name}
                  </button>
                ))}
                {!exact && (
                  <button
                    className="settings-action"
                    disabled={busy || !canSave}
                    onClick={() => void run(() => onImport(c, canvases))}
                  >
                    {prior.length ? "另开新版副本" : "在 KK 中继续"}
                  </button>
                )}
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
