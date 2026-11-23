import { Image, Pressable, View } from "react-native";
import { router } from "expo-router";
import { useApplication } from "../application/AppProvider.tsx";
import { mobilePath } from "../application/mobileRoutes.ts";
import { Label, Card } from "../ui/primitives.tsx";
import { PhoneLink } from "../ui/PhoneChrome.tsx";
import { useAction } from "../ui/useAction.ts";
import { useTheme } from "../ui/theme.tsx";
import type { MobileProject } from "../core/mobileModel.ts";
import type { ComposerEntry } from "./Composer.tsx";
import { Action } from "../ui/Action.tsx";

const entries = [
  ["text", "对话", require("../../assets/pen/dialogue.png")],
  ["image", "图片", require("../../assets/pen/image.png")],
  ["video", "视频", require("../../assets/pen/video.png")],
] as const;
export function PhoneCreationIntro({
  project,
  composer,
  onEntry,
}: {
  onEntry: (entry?: ComposerEntry) => void;
  project?: MobileProject;
  composer?: React.ReactNode;
}) {
  const t = useTheme(),
    { app } = useApplication(),
    { busy, run } = useAction();
  function begin(kind: "text" | "image" | "video", initialAction?: ComposerEntry) {
    void run(async () => {
      const ctx = app.context();
      if (!project) {
        onEntry(initialAction);
        try {
          await app.createProject("新创作");
        } catch (error) {
          onEntry(undefined);
          throw error;
        }
      }
      if (!app.valid(ctx)) return;
      const snapshot = app.getState().snapshot;
      const entry = snapshot?.projects.find(
        (p) => p.id === (project?.id ?? snapshot.activeProjectId),
      );
      if (entry && entry.composerDraft.kind !== kind)
        await app.saveDraft(
          entry.id,
          { ...entry.composerDraft, kind, outputCount: 1 },
          false,
          ctx.accountId,
        );
    });
  }
  return (
    <View style={{ gap: 16 }}>
      {project ? <Label title>从一句想法开始</Label> : null}
      <Label muted small>
        {project
          ? "选择模型，聊聊想法，或直接提交生成任务。"
          : "用对话整理想法，让灵感自然发生。"}
      </Label>
      {!project && (
        <View style={{ flexDirection: "row", gap: 8 }}>
          {entries.map(([kind, title, cover]) => (
            <Pressable
              key={kind}
              accessibilityRole="button"
              accessibilityLabel={title}
              disabled={busy}
              onPress={() => begin(kind)}
              style={{
                flex: 1,
                minWidth: 0,
                borderRadius: 16,
                overflow: "hidden",
                backgroundColor: t.phoneSurface,
              }}
            >
              <Image
                source={cover}
                resizeMode="cover"
                style={{ width: "100%", height: 88 }}
              />
              <View
                style={{
                  height: 44,
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <Label>{title}</Label>
              </View>
            </Pressable>
          ))}
        </View>
      )}
      {composer ?? (
        <View
          style={{
            borderRadius: 20,
            minHeight: 138,
            backgroundColor: t.phoneSurface,
            padding: 16,
            justifyContent: "space-between",
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="开始输入创作内容"
            disabled={busy}
            onPress={() => begin("text", "input")}
            style={{ minHeight: 44 }}
          >
            <Label muted>写下想法，开始一次创作…</Label>
          </Pressable>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Action
              compact
              quiet
              iconOnly
              icon="plus"
              label="添加附件"
              disabled={busy}
              onPress={() => begin("text", "add")}
            />
            <Action
              compact
              quiet
              label="选择模型"
              disabled={busy}
              onPress={() => begin("text", "models")}
            />
          </View>
        </View>
      )}
      {!project && <Label title>继续你的创作</Label>}
      <Card style={{ padding: 0, gap: 0, overflow: "hidden" }}>
        {project ? (
          <>
            <PhoneLink
              title="图片生成"
              detail="用文字描述画面"
              onPress={() => begin("image")}
            />
            <PhoneLink
              title="视频生成"
              detail="首尾帧、参考图与模型参数"
              onPress={() => begin("video")}
            />
            <PhoneLink
              title="音频与文案"
              detail="按连接能力提供"
              onPress={() => router.push(mobilePath("connections"))}
            />
            <PhoneLink
              title="生成任务"
              detail="查看进度与结果"
              onPress={() => router.push(mobilePath("tasks"))}
            />
          </>
        ) : (
          <>
            <PhoneLink
              title="查看全部项目"
              detail="整理与继续之前的想法"
              onPress={() => router.push(mobilePath("projects"))}
            />
            <PhoneLink
              title="任务与生成历史"
              detail="查看排队进度、生成记录与重试"
              onPress={() => router.push(mobilePath("tasks"))}
            />
          </>
        )}
      </Card>
    </View>
  );
}
