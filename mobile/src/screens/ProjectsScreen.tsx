import { PhoneHeader, PhoneDock } from "../ui/PhoneChrome.tsx";
import { mobilePath } from "../application/mobileRoutes.ts";
import { useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { useApplication } from "../application/AppProvider.tsx";
import {
  Action,
  Card,
  Content,
  Empty,
  Field,
  Label,
  Row,
  Screen,
} from "../ui/primitives.tsx";
import { Sheet } from "../ui/Sheet.tsx";
import { useAction } from "../ui/useAction.ts";
import { ProjectMetadata } from "./ProjectMetadata.tsx";
import { ProjectRestoreAction } from "./ProjectRestoreAction.tsx";
import { ProjectCover, projectCoverInfo } from "./ProjectCover.tsx";
import { radii, spacing } from "../ui/geometry.ts";
import { useTheme } from "../ui/theme.tsx";
export default function ProjectsScreen() {
  const { app, state } = useApplication(),
    { busy, run } = useAction(),
    colors = useTheme(),
    { width, fontScale } = useWindowDimensions(),
    twoColumns = width >= 360 && fontScale <= 1.3,
    [panel, setPanel] = useState<"filter" | "new" | "import" | null>(null),
    [pinnedOnly, setPinnedOnly] = useState(false),
    [search, setSearch] = useState(""),
    [groupFilter, setGroupFilter] = useState(""),
    [oldestFirst, setOldestFirst] = useState(false),
    [newName, setNewName] = useState(""),
    [actionsId, setActionsId] = useState<string>(),
    [editId, setEditId] = useState<string>(),
    [editName, setEditName] = useState(""),
    [deleting, setDeleting] = useState<string>();
  const projects = state.snapshot?.projects ?? [],
    filtered = projects.filter(
      (p) =>
        (!pinnedOnly || p.pinned) &&
        p.name.toLowerCase().includes(search.toLowerCase()) &&
        (!groupFilter.trim() || p.group === groupFilter.trim()),
    );
  const actionProject = projects.find((p) => p.id === actionsId),
    target = projects.find((p) => p.id === deleting),
    unresolved =
      Boolean(target && state.unsavedDraftProjectIds.includes(target.id)) ||
      target?.tasks.some(
        (t) =>
          [
            "queued",
            "running",
            "unknown",
            "partial",
            "offline",
            "interrupted",
          ].includes(t.status) ||
          ["submitted", "unknown"].includes(t.submissionState ?? ""),
      );
  return (
    <Screen>
      <PhoneHeader title="你的项目" />
      <Content gap={spacing.page}>
        <Row>
          <Action
            primary
            compact
            label="新建项目"
            onPress={() => setPanel("new")}
          />
          <Action
            compact
            label="导入项目…"
            onPress={() => setPanel("import")}
          />
        </Row>
        <Row>
          <Action
            compact
            selected={!pinnedOnly && !search && !groupFilter}
            label="全部"
            onPress={() => {
              setPinnedOnly(false);
              setSearch("");
              setGroupFilter("");
            }}
          />
          <Action
            compact
            label={oldestFirst ? "最早更新" : "最近更新"}
            icon="chevron"
            onPress={() => setOldestFirst(!oldestFirst)}
          />
          <Action
            compact
            iconOnly
            icon="sliders"
            label="筛选项目"
            onPress={() => setPanel("filter")}
          />
        </Row>

        {!filtered.length && (
          <Empty
            decorativeMark={false}
            title={projects.length ? "没有匹配项目" : "还没有项目"}
            description="创建后，草稿和生成记录保存在设备。"
          />
        )}
        <View
          style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.page }}
        >
          {filtered
            .slice()
            .sort(
              (a, b) =>
                Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
                (oldestFirst
                  ? a.updatedAt - b.updatedAt
                  : b.updatedAt - a.updatedAt),
            )
            .map((p) => (
              <View
                key={p.id}
                style={{
                  flexBasis: twoColumns ? "46%" : "100%",
                  flexGrow: twoColumns ? 1 : 0,
                  maxWidth: twoColumns
                    ? width >= 720
                      ? 336
                      : (width - spacing.page * 3) / 2
                    : "100%",
                  borderRadius: radii.card,
                  backgroundColor: colors.surface,
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`项目管理：${p.name}`}
                  onPress={() =>
                    router.push(mobilePath("project-detail", p.id))
                  }
                >
                  <ProjectCover project={p} />
                  <View style={[projectCoverInfo, { paddingRight: 48 }]}>
                    <Label title numberOfLines={1} selectable={false}>
                      {p.name}
                    </Label>
                    <Label muted small numberOfLines={1} selectable={false}>
                      {p.group ||
                        `${p.tasks.length} 个任务 · ${p.assetIds.length} 件素材`}
                    </Label>
                  </View>
                </Pressable>
                <Action
                  compact
                  iconOnly
                  icon="more"
                  label={`更多项目操作：${p.name}`}
                  style={{
                    position: "absolute",
                    right: 0,
                    bottom: spacing.controls,
                  }}
                  onPress={() => setActionsId(p.id)}
                />
              </View>
            ))}
        </View>
      </Content>
      <Sheet
        title={actionProject?.name ?? "项目操作"}
        open={Boolean(actionProject)}
        onClose={() => setActionsId(undefined)}
      >
        {actionProject && (
          <>
            <Action
              label="打开创作"
              busy={busy}
              onPress={() =>
                void run(async () => {
                  await app.openProject(actionProject.id);
                  setActionsId(undefined);
                  router.replace(mobilePath("landing"));
                })
              }
            />
            <ProjectMetadata project={actionProject} />
            <Action
              label="重命名"
              onPress={() => {
                setEditId(actionProject.id);
                setEditName(actionProject.name);
                setActionsId(undefined);
              }}
            />
            <Action
              danger
              label="删除项目"
              onPress={() => {
                setDeleting(actionProject.id);
                setActionsId(undefined);
              }}
            />
          </>
        )}
      </Sheet>
      <Sheet
        title="筛选项目"
        open={panel === "filter"}
        onClose={() => setPanel(null)}
      >
        {" "}
        <Action
          compact
          selected={pinnedOnly}
          label="只看星标项目"
          onPress={() => setPinnedOnly(!pinnedOnly)}
        />
        <Field label="搜索项目" value={search} onChangeText={setSearch} />
        <Field
          label="按分组筛选（留空显示全部）"
          value={groupFilter}
          onChangeText={setGroupFilter}
          maxLength={80}
        />
        <Action label="完成" onPress={() => setPanel(null)} />
      </Sheet>
      <Sheet
        title="新建项目"
        open={panel === "new"}
        onClose={() => setPanel(null)}
      >
        {" "}
        <Card>
          <Field label="新项目名称" value={newName} onChangeText={setNewName} />
          <Action
            primary
            label="创建项目"
            busy={busy}
            onPress={() =>
              void run(async () => {
                await app.createProject(newName || "新创作");
                setNewName("");
                setPanel(null);
                router.replace(mobilePath("landing"));
              })
            }
          />
        </Card>
      </Sheet>
      <Sheet
        title="导入项目"
        open={panel === "import"}
        onClose={() => setPanel(null)}
      >
        <ProjectRestoreAction />
      </Sheet>
      <Sheet
        title="重命名项目"
        open={Boolean(editId)}
        onClose={() => setEditId(undefined)}
      >
        <Field label="项目名称" value={editName} onChangeText={setEditName} />
        <Action
          primary
          label="保存名称"
          busy={busy}
          disabled={!editName.trim()}
          onPress={() =>
            void run(async () => {
              await app.renameProject(editId!, editName);
              setEditId(undefined);
            })
          }
        />
      </Sheet>
      <Sheet
        title="删除项目"
        open={Boolean(deleting)}
        onClose={() => setDeleting(undefined)}
      >
        <Label>
          删除“{target?.name}”的项目记录？原件仍保存在素材库。此操作无法撤销。
        </Label>
        <Action
          danger
          label="确认删除项目"
          busy={busy}
          disabled={unresolved}
          reason={
            unresolved
              ? "项目含未完成、未核对任务或未保存草稿，须先处理。"
              : undefined
          }
          onPress={() =>
            void run(async () => {
              await app.deleteProject(deleting!);
              setDeleting(undefined);
            })
          }
        />
      </Sheet>
      <PhoneDock active="projects" />
    </Screen>
  );
}
