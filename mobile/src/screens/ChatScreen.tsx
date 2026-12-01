import { mobilePath } from "../application/mobileRoutes.ts";
import {
  FlatList,
  Image,
  Pressable,
  Share,
  View,
  useWindowDimensions,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import { useApplication } from "../application/AppProvider.tsx";
import { Action, Content, Label, Row, Screen } from "../ui/primitives.tsx";
import { useTheme } from "../ui/theme.tsx";
import { useAction } from "../ui/useAction.ts";
import { Status } from "../ui/Status.tsx";
import { PhoneHeader, PhoneDock } from "../ui/PhoneChrome.tsx";
import { PhoneCreationIntro } from "./PhoneCreationIntro.tsx";
import { useCallback, useState } from "react";
import { Composer, type ComposerEntry } from "./Composer.tsx";
import { TaskOutput } from "../ui/TaskResults.tsx";
import { CompactComposer, creationPlaceholder } from "./CompactComposer.tsx";
import { phoneCreation as layout, spacing } from "../ui/geometry.ts";

export default function ChatScreen() {
  const { app, state } = useApplication(),
    t = useTheme(),
    { busy, run } = useAction();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [entry, setEntry] = useState<ComposerEntry>();
  const clearEntry = useCallback(() => setEntry(undefined), []);
  const project = state.snapshot?.projects.find(
    (item) => item.id === state.snapshot?.activeProjectId,
  );
  const chatting = Boolean(project?.tasks.length);
  const tall = height >= 740;
  function begin(
    kind: "text" | "image" | "video",
    initialAction?: ComposerEntry,
  ) {
    void run(async () => {
      const ctx = app.context();
      if (!project) {
        setEntry(initialAction);
        try {
          await app.createProject("新创作");
        } catch (error) {
          clearEntry();
          throw error;
        }
      }
      if (!app.valid(ctx)) return;
      const snapshot = app.getState().snapshot;
      const current = snapshot?.projects.find(
        (p) => p.id === (project?.id ?? snapshot.activeProjectId),
      );
      if (current && current.composerDraft.kind !== kind)
        await app.saveDraft(
          current.id,
          { ...current.composerDraft, kind, outputCount: 1 },
          false,
          ctx.accountId,
        );
    });
  }
  return (
    <Screen keyboard chat={chatting} creation={!chatting}>
      {!chatting && tall && (
        <View
          style={{
            height:
              Math.max(0, layout.safeTop - insets.top) + layout.headerOffset,
          }}
        />
      )}
      <PhoneHeader
        title={project?.name ?? "今天，想创造什么？"}
        creation={!chatting}
        action={
          height < 480 ? (
            <Action
              compact
              iconOnly
              icon="plus"
              label="新创作"
              busy={busy}
              onPress={() => void run(() => app.createProject("新创作"))}
            />
          ) : undefined
        }
      />
      {project && project.tasks.length > 0 ? (
        <>
          <FlatList
            data={project.tasks}
            keyExtractor={(task) => task.id}
            initialNumToRender={8}
            windowSize={5}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              padding: 16,
              paddingTop: 24,
              paddingBottom: 12,
              gap: 28,
              flexGrow: 1,
            }}
            showsVerticalScrollIndicator={false}
            renderItem={({ item: task }) => (
              <View style={{ gap: 16 }}>
                <View
                  style={{
                    marginLeft: 44,
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                    borderRadius: 20,
                    backgroundColor: t.userBubble,
                    alignSelf: "stretch",
                  }}
                >
                  <Label>{task.prompt}</Label>
                </View>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    minWidth: 0,
                  }}
                >
                  <Image
                    source={require("../../assets/icon.png")}
                    accessibilityLabel="KK Design"
                    style={{ width: 24, height: 24, borderRadius: 12 }}
                  />
                  <Label small style={{ fontWeight: "600" }}>
                    KK Design
                  </Label>
                  <Label
                    muted
                    small
                    numberOfLines={1}
                    style={{ flexShrink: 1 }}
                  >
                    {task.model || "模型未报告"}
                  </Label>
                </View>
                {task.status !== "succeeded" && <Status status={task.status} />}
                {task.outputs?.map((output) =>
                  output.status === "succeeded" && output.text !== undefined ? (
                    <View key={output.index} style={{ gap: 10 }}>
                      <Label>{output.text}</Label>
                      <Row>
                        <Action
                          compact
                          quiet
                          iconOnly
                          icon="copy"
                          label="复制"
                          onPress={() =>
                            void run(async () => {
                              if (
                                !(await Clipboard.setStringAsync(output.text!))
                              )
                                throw new Error(
                                  "当前平台未能复制，请选择文字后手动复制。",
                                );
                            })
                          }
                        />
                        <Action
                          compact
                          quiet
                          iconOnly
                          icon="share"
                          label="分享文字"
                          onPress={() =>
                            void run(() =>
                              Share.share({ message: output.text! }),
                            )
                          }
                        />
                      </Row>
                    </View>
                  ) : output.assetId ? (
                    <TaskOutput key={output.index} output={output} />
                  ) : null,
                )}
                {Boolean(state.streams[task.id]) &&
                  task.status !== "succeeded" && (
                    <Label>{state.streams[task.id]}</Label>
                  )}
                {Boolean(task.error) && (
                  <Label small danger>
                    {task.error}
                  </Label>
                )}
                <Row>
                  <Action
                    compact
                    quiet
                    icon="clock"
                    label="任务详情"
                    onPress={() =>
                      router.push({
                        pathname: mobilePath("task-detail"),
                        params: { id: task.id },
                      })
                    }
                  />
                  <Action
                    compact
                    quiet
                    label="消息记录"
                    onPress={() => router.push(mobilePath("messages"))}
                  />
                </Row>
              </View>
            )}
          />
          <Composer
            key={`${state.accountId!}:${project.id}`}
            project={project}
          />
          <PhoneDock active="landing" />
        </>
      ) : (
        <>
          <Content paddingTop={layout.bodyInset}>
            <PhoneCreationIntro project={project} onBegin={begin} busy={busy} />
          </Content>
          <View
            testID="phone-creation-dock"
            style={{
              width: "100%",
              maxWidth: 720,
              alignSelf: "center",
              paddingHorizontal: spacing.page,
              paddingTop: spacing.page,
              paddingBottom: tall
                ? Math.max(0, layout.safeBottom - insets.bottom)
                : spacing.controls,
              gap: height < 480 ? 0 : tall ? layout.dockGap : spacing.controls,
              backgroundColor: t.phoneBackground,
            }}
          >
            {project ? (
              <Composer
                key={project.id}
                project={project}
                compact
                entry={entry}
                onEntryHandled={clearEntry}
              />
            ) : (
              <CompactComposer
                mode="自动"
                busy={busy}
                uploadLabel="添加附件"
                onAdd={() => begin("text", "add")}
                onModel={() => begin("text", "models")}
                onExtensions={() => begin("text", "extensions")}
                onMode={() => begin("text", "parameters")}
                onVoice={() => begin("text", "voice")}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="开始输入创作内容"
                  disabled={busy}
                  onPress={() => begin("text", "input")}
                  style={{ minHeight: 48 }}
                >
                  <Label muted>{creationPlaceholder}</Label>
                </Pressable>
              </CompactComposer>
            )}
            <PhoneDock active="landing" showCreate={!project} inset={false} />
          </View>
        </>
      )}
    </Screen>
  );
}
