import { Image, Pressable, View } from "react-native";
import { router } from "expo-router";
import { mobilePath } from "../application/mobileRoutes.ts";
import { Label, Card } from "../ui/primitives.tsx";
import { PhoneLink } from "../ui/PhoneChrome.tsx";
import { useTheme } from "../ui/theme.tsx";
import type { MobileProject } from "../core/mobileModel.ts";
import {
  phoneCreation as layout,
  radii,
  spacing,
  typography,
} from "../ui/geometry.ts";

const entries = [
  ["text", "对话", require("../../assets/pen/dialogue.png")],
  ["image", "图片", require("../../assets/pen/image.png")],
  ["video", "视频", require("../../assets/pen/video.png")],
] as const;
export function PhoneCreationIntro({
  project,
  busy,
  onBegin,
}: {
  onBegin: (kind: "text" | "image" | "video") => void;
  project?: MobileProject;
  busy: boolean;
}) {
  const t = useTheme();
  return (
    <View style={{ gap: spacing.page }}>
      {project ? <Label title>从一句想法开始</Label> : null}
      <Label muted style={typography.caption}>
        {project
          ? "选择模型，聊聊想法，或直接提交生成任务。"
          : "用对话整理想法，让灵感自然发生。"}
      </Label>
      {!project && (
        <View style={{ flexDirection: "row", gap: spacing.controls }}>
          {entries.map(([kind, title, cover]) => (
            <Pressable
              key={kind}
              accessibilityRole="button"
              accessibilityLabel={title}
              disabled={busy}
              onPress={() => onBegin(kind)}
              style={{
                flex: 1,
                minWidth: 0,
                padding: 4,
                borderRadius: layout.composerRadius,
                overflow: "hidden",
                backgroundColor: t.phoneSurface,
              }}
            >
              <Image
                source={cover}
                resizeMode="cover"
                style={{ width: "100%", height: 88, borderRadius: radii.card }}
              />
              <View
                style={{
                  height: layout.control,
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <Label style={{ fontWeight: "500" }}>{title}</Label>
              </View>
            </Pressable>
          ))}
        </View>
      )}
      <Card
        style={{
          padding: 0,
          gap: 0,
          overflow: "hidden",
          backgroundColor: t.phoneSurface,
          borderRadius: layout.composerRadius,
        }}
      >
        {project ? (
          <>
            <PhoneLink
              title="图片生成"
              detail="用文字描述画面"
              onPress={() => onBegin("image")}
            />
            <PhoneLink
              title="视频生成"
              detail="首尾帧、参考图与模型参数"
              onPress={() => onBegin("video")}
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
          <PhoneLink
            title="任务与生成历史"
            detail="查看排队进度、生成记录与重试"
            onPress={() => router.push(mobilePath("tasks"))}
          />
        )}
      </Card>
    </View>
  );
}
