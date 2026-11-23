import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { saveComfyRoot } from "../comfyui/index.ts";
interface Library {
  root: string;
  weights: Array<{ file: string; category: string; bytes: number }>;
  launchable: boolean;
}
export default function SharedModels() {
  const [library, setLibrary] = useState<Library | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!isTauri()) return;
    let live = true;
    invoke<Library | null>("minimax_models")
      .then((r) => {
        if (live) setLibrary(r);
      })
      .catch(() => {
        if (live) setMessage("无法读取共享模型目录");
      });
    return () => {
      live = false;
    };
  }, []);
  if (!library?.weights.length)
    return message ? <p role="status">{message}</p> : null;
  return (
    <details>
      <summary>已下载的本地模型 · {library.weights.length}</summary>
      <ul>
        {library.weights.map((w) => (
          <li key={w.file}>
            {w.file} · {(w.bytes / 1024 ** 3).toFixed(2)} GiB
          </li>
        ))}
      </ul>
      {library.launchable ? (
        <button
          className="settings-action secondary"
          onClick={() => {
            try {
              saveComfyRoot(library.root);
              setMessage(
                "已使用现有目录。在画布的 ComfyUI 工作流中启动并选择模型。",
              );
            } catch {
              setMessage("无法保存模型目录");
            }
          }}
        >
          在 KK 中使用此 ComfyUI 目录
        </button>
      ) : (
        <p>已找到权重，仍需配置可用的运行器。</p>
      )}
      {message && <p role="status">{message}</p>}
    </details>
  );
}
