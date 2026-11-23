import { invoke, isTauri } from "@tauri-apps/api/core";
import { openDirectorStage } from "../../runtime/directorStage.ts";
import type {
  SlashCommand,
  SlashCommandContext,
} from "../../features/commands/index.ts";

export function executeComposerCommand(
  cmd: SlashCommand,
  context: SlashCommandContext,
) {
  const report = async (message: string) => {
    if (context.setStatus) context.setStatus(message);
    else if (isTauri()) {
      const dialog = await import("@tauri-apps/plugin-dialog");
      await dialog.message(message, { title: "KK Design" });
    }
  };
  return Promise.resolve()
    .then(() =>
      cmd.execute({
        ...context,
        openPresentation: () => invoke<void>("open_presentation_preview"),
        openDirector: () => openDirectorStage(context.projectId),
        manageCodeProject: async (action) => {
          const result = await invoke<string | null>("manage_code_project", {
            action,
          });
          if (result)
            await report(action === "status" ? result : "已保存到 " + result);
        },
        editSequence: async (action, values) => {
          const path = await invoke<string | null>("edit_clip_project", {
            action,
            values,
          });
          if (path) await report("已保存到 " + path);
        },
        editMedia: async (operation, range) => {
          if (range.some((value) => !Number.isFinite(value))) {
            throw new Error(
              operation === "erase-text"
                ? "请输入有效的左、上、右、下坐标，例如 0.2 0.8 0.8 0.9。"
                : "请在上一行输入有效的起止秒数，例如 1.5 5。",
            );
          }
          const path = await invoke<string | null>("edit_local_media", {
            operation,
            range,
          });
          if (path) await report("已导出到 " + path);
        },
      }),
    )
    .catch((err: unknown) =>
      report(err instanceof Error ? err.message : String(err)),
    );
}
