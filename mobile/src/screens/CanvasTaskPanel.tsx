import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { mobilePath } from "../application/mobileRoutes.ts";
import { useApplication } from "../application/AppProvider.tsx";
import type { MobileProject } from "../core/mobileModel.ts";
import { Action, Field, Label, Row } from "../ui/primitives.tsx";
import { Sheet } from "../ui/Sheet.tsx";
import { taskLabels } from "../ui/Status.tsx";
import { matchesTask, taskGroups, type TaskGroup } from "../ui/taskFilters.ts";
import { spacing } from "../ui/geometry.ts";

export function CanvasTaskPanel({ project }: { project: MobileProject }) {
  const { state } = useApplication();
  const [level, setLevel] = useState<"summary" | "batch">();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<TaskGroup>("全部");
  const tasks = project.tasks
    .slice()
    .reverse()
    .filter((task) => matchesTask(task, query, group));
  const active = project.tasks.filter(
    ({ status }) => status === "queued" || status === "running",
  ).length;
  function openWorkbench() {
    setLevel(undefined);
    router.push({
      pathname: mobilePath("tasks"),
      params: { project: project.id, query, group, workbench: "1" },
    });
  }
  return (
    <>
      <Action
        compact
        label="任务列表"
        detail={active ? `${active} 项执行中` : undefined}
        onPress={() => setLevel("summary")}
      />
      <Sheet
        title={level === "batch" ? "画布批次任务" : "任务列表"}
        open={Boolean(level)}
        onClose={() => setLevel(undefined)}
        footer={
          <Action
            primary
            label={level === "summary" ? "展开批次列表" : "打开任务工作台"}
            onPress={
              level === "summary" ? () => setLevel("batch") : openWorkbench
            }
          />
        }
      >
        {level === "batch" && (
          <>
            <Field
              label="搜索任务"
              placeholder="搜索任务"
              hideLabel
              value={query}
              onChangeText={setQuery}
            />
            <Row>
              {taskGroups.map((item) => (
                <Action
                  compact
                  key={item}
                  label={item}
                  selected={group === item}
                  onPress={() => setGroup(item)}
                />
              ))}
            </Row>
          </>
        )}
        {tasks.length ? (
          <View style={{ gap: spacing.controls }}>
            {tasks.slice(0, level === "summary" ? 3 : 12).map((task) => (
              <Action
                key={task.id}
                label={task.prompt || task.model || "任务"}
                detail={`${taskLabels[task.status]} · ${task.completedOutputs}/${task.requestedOutputs}`}
                disabled={!state.snapshot}
                onPress={() => {
                  setLevel(undefined);
                  router.push(mobilePath("task-detail", task.id));
                }}
              />
            ))}
          </View>
        ) : (
          <Label muted>{query ? "没有匹配任务" : "当前范围暂无任务"}</Label>
        )}
      </Sheet>
    </>
  );
}
