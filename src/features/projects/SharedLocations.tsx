import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";

export default function SharedLocations() {
  const [roots, setRoots] = useState<Record<string, number>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const reload = () =>
    invoke<Record<string, number>>("minimax_shared_roots").then(setRoots);
  async function relocate(old: string) {
    setBusy(true);
    setMessage("");
    try {
      const result = await invoke<[number, number] | null>("minimax_relink", {
        old,
      });
      if (result) {
        setMessage(
          "已定位 " + result[0] + " 份原件，另有 " + result[1] + " 份未匹配。",
        );
        await reload();
      }
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open)
          void reload().catch(() => setMessage("无法读取共享位置"));
      }}
    >
      <summary>重新定位共享素材</summary>
      {Object.entries(roots).map(([root, count]) => (
        <button
          key={root}
          className="settings-action secondary"
          title={root}
          disabled={busy}
          onClick={() => void relocate(root)}
        >
          {root} · {count} 个原件
        </button>
      ))}
      {!Object.keys(roots).length && (
        <p>打开项目后，这里会列出已引用的原件目录。</p>
      )}
      {message && <p role="status">{message}</p>}
    </details>
  );
}
