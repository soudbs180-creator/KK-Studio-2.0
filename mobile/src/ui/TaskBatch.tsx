import { useState } from "react";
import { View } from "react-native";
import type {
  CreationTask,
  CreationTaskOutput,
} from "@kk-studio/creation-contracts";
import { Action, Card, Label, Row } from "./primitives.tsx";
import { radii, spacing } from "./geometry.ts";
import { TaskOutput } from "./TaskResults.tsx";
import { useTheme } from "./theme.tsx";

const outputNames = {
  waiting: "排队",
  running: "运行中",
  succeeded: "完成",
  failed: "失败",
  unknown: "待核对",
  cancelled: "取消",
} satisfies Record<CreationTaskOutput["status"], string>;
const statuses = Object.keys(outputNames) as CreationTaskOutput["status"][];

export function TaskBatch({ task }: { task: CreationTask }) {
  const [selectedIndex, setSelectedIndex] = useState<number>();
  const theme = useTheme();
  const outputs = task.outputs ?? [];
  const selected =
    outputs.find(({ index }) => index === selectedIndex) ??
    outputs.find(({ status }) => status === "succeeded") ??
    outputs[0];
  const counts = {
    waiting: 0,
    running: 0,
    succeeded: 0,
    failed: 0,
    unknown: 0,
    cancelled: 0,
  };
  for (const output of outputs) counts[output.status]++;
  const tones = {
    waiting: theme.controlBorder,
    running: theme.accent,
    succeeded: theme.success,
    failed: theme.danger,
    unknown: theme.text,
    cancelled: theme.muted,
  };
  const unknown = task.status === "unknown" || counts.unknown > 0;
  return (
    <View style={{ gap: spacing.content }}>
      <Label title>批次输出</Label>
      <Label>
        已归档 {task.completedOutputs} / {task.requestedOutputs}
      </Label>
      {outputs.length > 0 && (
        <View
          style={{
            flexDirection: "row",
            overflow: "hidden",
            borderRadius: radii.control,
            height: spacing.controls,
            backgroundColor: theme.input,
          }}
        >
          {statuses
            .filter((status) => counts[status] > 0)
            .map((status) => (
              <View
                key={status}
                style={{ flex: counts[status], backgroundColor: tones[status] }}
              />
            ))}
        </View>
      )}
      {outputs.length > 0 && (
        <Row>
          {statuses.map((status) => (
            <Label key={status} small muted>
              {outputNames[status]} {counts[status]}
            </Label>
          ))}
        </Row>
      )}
      {unknown && (
        <Label muted>请先核对原任务回执。待核对输出不能重复提交。</Label>
      )}
      {!selected ? (
        <Label muted>尚无输出记录。</Label>
      ) : (
        <>
          {outputs.map((output) => (
            <View key={output.index} style={{ gap: spacing.controls }}>
              <Action
                label={`输出 ${String(output.index + 1).padStart(2, "0")} · ${outputNames[output.status]}`}
                selected={output.index === selected.index}
                onPress={() => setSelectedIndex(output.index)}
              />
              {output.index !== selected.index && output.error && (
                <Label muted small>
                  {output.error}
                </Label>
              )}
            </View>
          ))}
          <Card style={{ backgroundColor: theme.input }}>
            <Label title>所选输出 · 执行详情</Label>
            <TaskOutput output={selected} />
          </Card>
        </>
      )}
    </View>
  );
}
