import { PhoneHeader } from "../ui/PhoneChrome.tsx";
import { mobilePath } from "../application/mobileRoutes.ts";
import { useState } from "react";
import { FlatList, View } from "react-native";
import {
  unifiedTaskStatuses,
  type CreationTaskStatus,
} from "@kk-studio/creation-contracts";
import { router, useLocalSearchParams } from "expo-router";
import { useApplication } from "../application/AppProvider.tsx";
import {
  Action,
  Card,
  Empty,
  Field,
  Label,
  Row,
  Screen,
} from "../ui/primitives.tsx";
import { Status, taskLabels } from "../ui/Status.tsx";
import { Sheet } from "../ui/Sheet.tsx";
import { TaskResults } from "../ui/TaskResults.tsx";
import { matchesTask, taskGroups, type TaskGroup } from "../ui/taskFilters.ts";
export default function TasksScreen({
  history = false,
}: {
  history?: boolean;
}) {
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
  return (
    <Screen>
      <PhoneHeader title={history ? "生成历史" : "任务工作台"} back />
      <FlatList
        data={tasks}
        keyExtractor={({ task }) => task.id}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={3}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 32,
          gap: 16,
          flexGrow: 1,
          width: "100%",
          maxWidth: 720,
          alignSelf: "center",
        }}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <Field
              label="搜索任务或模型"
              hideLabel
              placeholder="搜索任务或模型"
              value={search}
              onChangeText={setSearch}
            />
            <Row>
              {taskGroups.map((item) => (
                <Action
                  key={item}
                  label={item}
                  compact
                  selected={!filter && item === group}
                  onPress={() => {
                    setGroup(item);
                    setFilter(undefined);
                  }}
                />
              ))}
              <Action
                compact
                iconOnly
                icon="sliders"
                selected={Boolean(filter)}
                label={filter ? `状态筛选：${taskLabels[filter]}` : "状态筛选"}
                onPress={() => setPicker(true)}
              />
            </Row>
          </View>
        }
        ListEmptyComponent={
          <View>
            <Empty
              decorativeMark={false}
              title={
                filter || search || group !== "全部"
                  ? "没有匹配记录"
                  : history
                    ? "还没有生成记录"
                    : "还没有任务"
              }
              description={
                history
                  ? "已归档结果会保存在这里。"
                  : "提交后，在这里查看进度、结果与重试。"
              }
            >
              <Action
                primary
                label={history ? "查看任务" : "开始创作"}
                onPress={() =>
                  router.push(mobilePath(history ? "tasks" : "landing"))
                }
              />
            </Empty>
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
        <Action
          label="全部"
          onPress={() => {
            setFilter(undefined);
            setGroup("全部");
            setPicker(false);
          }}
        />
        {unifiedTaskStatuses.map((status) => (
          <Action
            key={status}
            label={taskLabels[status]}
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
