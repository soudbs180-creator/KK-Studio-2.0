import { PhoneHeader } from "../ui/PhoneChrome.tsx";
import { mobilePath } from "../application/mobileRoutes.ts";
import { useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  unifiedTaskStatuses,
  type CreationTaskStatus,
} from "@kk-studio/creation-contracts";
import { router, useLocalSearchParams } from "expo-router";
import { useApplication } from "../application/AppProvider.tsx";
import { Action, Card, Field, Icon, Label, Row, Screen } from "../ui/primitives.tsx";
import { Status, taskLabels } from "../ui/Status.tsx";
import { Sheet } from "../ui/Sheet.tsx";
import { TaskResults } from "../ui/TaskResults.tsx";
import { matchesTask, taskGroups, type TaskGroup } from "../ui/taskFilters.ts";
import {
  phoneCreation as layout,
  radii,
  spacing,
  typography,
} from "../ui/geometry.ts";
import { useTheme } from "../ui/theme.tsx";

export default function TasksScreen({
  history = false,
}: {
  history?: boolean;
}) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    project?: string;
    query?: string;
    group?: string;
  }>();
  const { app, state } = useApplication(),
    [search, setSearch] = useState(
      typeof params.query === "string" ? params.query : "",
    ),
    [group, setGroup] = useState<TaskGroup>(
      taskGroups.find((item) => item === params.group) ?? "全部",
    ),
    [filter, setFilter] = useState<CreationTaskStatus>(),
    [picker, setPicker] = useState(false);
  const tasks = app
    .allTasks()
    .filter(
      ({ projectId, task }) =>
        (!params.project || projectId === params.project) &&
        (!history || task.completedOutputs > 0) &&
        (!filter || task.status === filter) &&
        matchesTask(task, search, group),
    )
    .sort((a, b) => b.task.createdAt - a.task.createdAt);
  const filtered = Boolean(filter) || group !== "全部";
  const statusLabel = filter
    ? taskLabels[filter]
    : filtered
      ? group
      : "全部状态";
  const emptyTitle =
    filtered || search.trim()
      ? "没有匹配记录"
      : history
        ? "还没有生成记录"
        : "还没有任务";
  const primaryControl = {
    height: layout.control,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: layout.composerRadius,
  } as const;
  return (
    <Screen creation>
      <View
        style={{
          height:
            Math.max(0, layout.safeTop - insets.top) + layout.headerOffset,
        }}
      />
      <PhoneHeader
        title={history ? "生成历史" : "任务"}
        creation
        back
        backPlate
      />
      <FlatList
        data={tasks}
        keyExtractor={({ task }) => task.id}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={3}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: spacing.page,
          paddingTop: spacing.content,
          paddingBottom: 32,
          gap: spacing.page,
          flexGrow: 1,
          width: "100%",
          maxWidth: 720,
          alignSelf: "center",
        }}
        ListHeaderComponent={
          <View style={{ gap: spacing.page }}>
            <Field
              label="搜索任务或模型"
              hideLabel
              leadingIcon="search"
              placeholder="搜索任务或模型"
              value={search}
              onChangeText={setSearch}
              style={{
                height: 48,
                paddingVertical: 0,
                borderColor: colors.controlBorder,
                borderRadius: radii.control,
                backgroundColor: colors.phoneSurface,
              }}
            />
            <Row>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: filtered }}
                aria-pressed={filtered}
                onPress={() => setPicker(true)}
                style={({ pressed }) => ({
                  ...primaryControl,
                  minWidth: 88,
                  paddingHorizontal: spacing.controls,
                  backgroundColor: colors.text,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <Label
                  selectable={false}
                  style={{
                    ...typography.action,
                    color: colors.phoneSurface,
                  }}
                >
                  {statusLabel}
                </Label>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="状态筛选"
                onPress={() => setPicker(true)}
                style={({ pressed }) => ({
                  ...primaryControl,
                  width: layout.control,
                  borderRadius: layout.control / 2,
                  backgroundColor: pressed
                    ? colors.selected
                    : colors.phoneSurface,
                })}
              >
                <Icon name="sliders" size={24} />
              </Pressable>
            </Row>
          </View>
        }
        ListEmptyComponent={
          <View
            style={{
              alignItems: "center",
              paddingTop: 40,
              paddingHorizontal: spacing.page,
            }}
          >
            <Label
              title
              style={{ fontWeight: "500", lineHeight: 27, textAlign: "center" }}
            >
              {emptyTitle}
            </Label>
            <Label
              muted
              style={{
                lineHeight: 22,
                marginTop: spacing.content,
                textAlign: "center",
              }}
            >
              {history
                ? "已归档结果会保存在这里。"
                : "提交后，在这里查看进度、结果与重试。"}
            </Label>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push(mobilePath(history ? "tasks" : "landing"))
              }
              style={({ pressed }) => ({
                ...primaryControl,
                width: 230,
                maxWidth: "100%",
                marginTop: spacing.content,
                backgroundColor: colors.text,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Label
                selectable={false}
                style={{ ...typography.action, color: colors.phoneSurface }}
              >
                {history ? "查看任务" : "开始创作"}
              </Label>
            </Pressable>
          </View>
        }
        renderItem={({ item: { projectId, task } }) => (
          <Card>
            <Row>
              <Status status={task.status} />
              <Label small muted>
                {state.snapshot?.projects.find((p) => p.id === projectId)?.name}
              </Label>
            </Row>
            <TaskResults task={task} />
            {task.completedOutputs === 0 && <Label>{task.prompt}</Label>}
            {Boolean(task.error) && (
              <Label small danger>
                {task.error}
              </Label>
            )}
            <Label muted small>
              {task.model} · {task.completedOutputs}/{task.requestedOutputs}{" "}
              已保存
            </Label>
            <Action
              label="查看详情"
              onPress={() =>
                router.push({
                  pathname: mobilePath("task-detail"),
                  params: { id: task.id },
                })
              }
            />
          </Card>
        )}
      />
      <Sheet title="任务状态" open={picker} onClose={() => setPicker(false)}>
        {taskGroups.map((item) => (
          <Action
            key={item}
            label={item === "全部" ? "全部状态" : item}
            selected={!filter && group === item}
            onPress={() => {
              setGroup(item);
              setFilter(undefined);
              setPicker(false);
            }}
          />
        ))}
        {unifiedTaskStatuses.map((status) => (
          <Action
            key={status}
            label={taskLabels[status]}
            selected={filter === status}
            onPress={() => {
              setFilter(status);
              setGroup("全部");
              setPicker(false);
            }}
          />
        ))}
      </Sheet>
    </Screen>
  );
}
