import { invoke, isTauri } from "@tauri-apps/api/core";

export async function openDirectorStage(projectId?: string) {
  if (isTauri()) {
    await invoke("open_director_stage", { projectId: projectId ?? null });
    return;
  }
  const url = new URL("src/components/director/director.html", location.href);
  url.searchParams.set("project", projectId ?? "home");
  window.open(url, "_blank", "noopener");
}
