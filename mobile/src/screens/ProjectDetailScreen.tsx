import { mobilePath } from "../application/mobileRoutes.ts";
import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useApplication } from "../application/AppProvider.tsx";
import { sharePortableText } from "../application/portableFiles";
import {
  Action,
  Card,
  Content,
  Empty,
  Label,
  Screen,
} from "../ui/primitives.tsx";
import { Sheet } from "../ui/Sheet.tsx";
import { useAction } from "../ui/useAction.ts";
import { ProjectMetadata } from "./ProjectMetadata.tsx";
import { ProjectRestoreAction } from "./ProjectRestoreAction.tsx";
import { ProjectCover, projectCoverInfo } from "./ProjectCover.tsx";
import { PhoneDock, PhoneHeader, PhoneLink } from "../ui/PhoneChrome.tsx";
import { spacing } from "../ui/geometry.ts";
export default function ProjectDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    { app, state } = useApplication();
  const { busy, run } = useAction();
  const [fork, setFork] = useState(false);
  const project = state.snapshot?.projects.find((p) => p.id === id),
    scope = state.accountId!;
  if (!project)
    return (
      <Screen>
        <PhoneHeader title="项目详情" back />
        <Content>
          <Empty title="项目不存在" description="返回项目列表重新读取。" />
        </Content>
      </Screen>
    );
  const retained = state.unsavedDraftProjectIds.includes(id);
  return (
    <Screen>
      <PhoneHeader title="项目详情" back />
      <Content gap={spacing.page}>
        <Card style={{ padding: 0, gap: 0 }}>
          <ProjectCover project={project} detail />
          <View style={projectCoverInfo}>
            <Label title>{project.name}</Label>
            <Label muted small>
              {project.group ? `${project.group} · ` : ""}
              {project.tasks.length} 个任务 ·{" "}
              {project.messages.filter((m) => m.deletedAt === undefined).length}{" "}
              条消息 · 版本 {project.revision}
            </Label>
          </View>
        </Card>
        <Card style={{ padding: 0, gap: 0 }}>
          <PhoneLink
            title="打开创作"
            detail="继续当前项目"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                if (app.context().accountId !== scope)
                  throw new Error("会话已变化。");
                await app.openProject(id);
                if (app.getState().accountId === scope)
                  router.replace(mobilePath("landing"));
              })
            }
          />
          <PhoneLink
            title="消息记录与导出"
            detail="查看和导出项目消息"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                if (app.context().accountId !== scope)
                  throw new Error("会话已变化。");
                await app.openProject(id);
                if (app.getState().accountId === scope)
                  router.push(mobilePath("messages"));
              })
            }
          />
          <ProjectMetadata project={project} grouped />
        </Card>
        <Card style={{ padding: 0, gap: 0 }}>
          <ProjectRestoreAction grouped />
          <PhoneLink
            title="创建独立副本"
            detail={retained ? "先恢复保存保留草稿" : "复制当前已保存的项目"}
            disabled={retained}
            onPress={() => setFork(true)}
          />
          <PhoneLink
            title="提案、预览与批准"
            onPress={() => router.push(mobilePath("project-proposals", id))}
          />
          <PhoneLink
            title="导出项目包与原件"
            detail={
              retained ? "先核对并保存保留草稿" : "打包项目记录和引用原件"
            }
            disabled={busy || retained}
            onPress={() =>
              void run(async () => {
                const ctx = app.context();
                if (ctx.accountId !== scope) throw new Error("会话已变化。");
                const payload = await app.projects.backup(id, scope);
                if (app.valid(ctx))
                  await sharePortableText(
                    payload,
                    "kk-project.json",
                    () => app.valid(ctx),
                    "application/json",
                    64 * 1024 * 1024,
                  );
              })
            }
          />
        </Card>
        <View>
          {project.restoredFrom && (
            <Label muted>
              此项目来自独立恢复，原项目记录保留。历史任务及远端回执只作证据，不会查询或继续原作业。
            </Label>
          )}
          {(project.executionReceipts?.filter((r) => r.readOnly).length ?? 0) >
            0 && <Label muted>包含只读历史作业回执。</Label>}
          <Label muted small>
            恢复先预检，不自动接入模型或重复生成。画布与节点编辑在电脑端继续。
          </Label>
        </View>
      </Content>
      <PhoneDock active="projects" showCreate />
      <Sheet title="创建独立副本" open={fork} onClose={() => setFork(false)}>
        <Label>
          复制当前已保存项目及原件引用。任务和消息采用新身份，远端作业只作历史记录。
        </Label>
        <Action
          primary
          label="确认创建副本"
          busy={busy}
          onPress={() =>
            void run(async () => {
              await app.projects.fork(id, scope);
              setFork(false);
              if (app.getState().accountId === scope)
                router.replace(mobilePath("projects"));
            })
          }
        />
      </Sheet>
    </Screen>
  );
}
