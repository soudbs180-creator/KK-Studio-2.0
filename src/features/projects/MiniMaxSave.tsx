import { useEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import type { CreationProject } from "../../domain/creationTypes";
import { minimaxExchangePayload } from "./minimaxExchangePayload";

export default function MiniMaxSave({
  project,
  flush,
}: {
  project: CreationProject;
  flush: () => Promise<void>;
}) {
  const [bound, setBound] = useState<string>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const current = useRef({ project, flush });
  current.current = { project, flush };
  useEffect(() => {
    let live = true;
    setMessage("");
    if (isTauri() && project.id.startsWith("mm-")) {
      void invoke<boolean>("minimax_source_bound", { id: project.id })
        .then((found) => {
          if (live) setBound(found ? project.id : undefined);
        })
        .catch(() => {
          if (live) setMessage("无法读取原工程绑定");
        });
    }
    return () => {
      live = false;
    };
  }, [project.id]);
  async function save() {
    const { project: p, flush: persist } = current.current;
    if (saving.current || bound !== p.id) return;
    saving.current = true;
    setBusy(true);
    try {
      await persist();
      if (current.current.project.id !== p.id) return;
      await invoke("minimax_save_source", {
        id: p.id,
        project: minimaxExchangePayload(current.current.project),
      });
      if (current.current.project.id === p.id) setMessage("已保存到原工程");
    } catch (error) {
      if (current.current.project.id === p.id) setMessage(String(error));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    if (bound !== project.id) return;
    const keyboard = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === "s" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        if (!e.repeat) void save();
      }
    };
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, [bound, project.id]);
  const history = project.importedTaskHistory;
  return (
    <>
      {history?.length ? (
        <details>
          <summary>原工程任务 · {history.length}</summary>
          {history.map((task) => (
            <p key={task.id}>
              {task.model ?? task.operation} · {task.status} · 预估{" "}
              {task.estimatedCredits ?? "未知"} 积分 · 实付{" "}
              {task.actualCredits ?? "未提供"} 积分
            </p>
          ))}
        </details>
      ) : null}
      {bound === project.id && (
        <button
          className="ui-button"
          disabled={busy}
          onClick={() => void save()}
          title="Ctrl+S"
        >
          保存原工程
        </button>
      )}
      {message && <span role="status">{message}</span>}
    </>
  );
}
