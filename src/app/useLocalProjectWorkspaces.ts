import { useEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import type { MiniMaxCanvas } from "../features/projects/index.ts";
export function useLocalProjectWorkspaces(
  continueMiniMax: (
    canvas: MiniMaxCanvas,
    siblings: MiniMaxCanvas[],
  ) => Promise<void>,
  canNavigateWorkspace: () => boolean,
) {
  const pending = useRef(false);
  const [localWorkspaces, setLocalWorkspaces] = useState<
    Array<{ name: string; path: string; updatedAt?: number; cover?: string }>
  >([]);
  const [localWorkspacesBusy, setLocalWorkspacesBusy] = useState(false);
  const [localWorkspacesError, setLocalWorkspacesError] = useState("");
  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    invoke<
      Array<{ name: string; path: string; updatedAt?: number; cover?: string }>
    >("minimax_workspaces")
      .then((rows) => {
        if (alive) setLocalWorkspaces(rows);
      })
      .catch((error) => {
        if (alive)
          setLocalWorkspacesError(
            error instanceof Error ? error.message : String(error),
          );
      });
    return () => {
      alive = false;
    };
  }, []);
  async function openLocalWorkspace(
    mode: "directory" | "archive" | "known" = "directory",
    knownPath?: string,
  ): Promise<void> {
    if (!canNavigateWorkspace()) return;
    if (!isTauri() || pending.current) return;
    pending.current = true;
    setLocalWorkspacesBusy(true);
    setLocalWorkspacesError("");
    try {
      const canvases = await invoke<MiniMaxCanvas[]>("minimax_open", {
        mode,
        knownPath: knownPath ?? null,
        date: new Date().toISOString(),
      });
      if (!canvases.length) {
        setLocalWorkspacesError("所选目录中没有可打开的项目。");
        return;
      }
      await continueMiniMax(canvases[0], canvases);
    } catch (error) {
      setLocalWorkspacesError(
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      pending.current = false;
      setLocalWorkspacesBusy(false);
    }
  }

  return {
    localWorkspaces,
    localWorkspacesBusy,
    localWorkspacesError,
    openLocalWorkspace,
  };
}
