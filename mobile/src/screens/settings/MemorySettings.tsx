import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useApplication } from "../../application/AppProvider.tsx";
import { errorMessage } from "../../application/types.ts";
import {
  MEMORY_LIMIT,
  memoryScopes,
  memoryTypes,
  type MemoryScope,
  type MemoryType,
} from "../../core/manualMemory.ts";
import { Action, Card, Field, Icon, Label } from "../../ui/primitives.tsx";
import { Sheet } from "../../ui/Sheet.tsx";
import { radii, spacing } from "../../ui/geometry.ts";
import { touchTarget, useTheme } from "../../ui/theme.tsx";
import { useAction } from "../../ui/useAction.ts";

const scopes = Object.keys(memoryScopes) as MemoryScope[];
const types = Object.keys(memoryTypes) as MemoryType[];

function MemoryChoice<T extends string>({
  label,
  values,
  names,
  value,
  onChange,
  unavailable,
  disabled,
}: {
  label: string;
  values: readonly T[];
  names: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
  unavailable?: (value: T) => boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const theme = useTheme();
  return (
    <View style={{ flex: 1, gap: spacing.controls }}>
      <Label small muted>
        {label}
      </Label>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={names[value]}
        accessibilityState={{ expanded: open, disabled }}
        disabled={disabled}
        style={({ pressed }) => ({
          minHeight: touchTarget,
          paddingHorizontal: spacing.controls,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing.controls,
          borderWidth: 1,
          borderColor: theme.controlBorder,
          borderRadius: radii.control,
          backgroundColor: pressed ? theme.selected : theme.input,
        })}
        onPress={() => setOpen(!open)}
      >
        <Label small numberOfLines={1} selectable={false}>{names[value]}</Label>
        <Icon name="chevron" size={16} />
      </Pressable>
      {open &&
        values.map((item) => (
          <Action
            key={item}
            label={names[item]}
            selected={item === value}
            disabled={disabled || unavailable?.(item)}
            onPress={() => {
              onChange(item);
              setOpen(false);
            }}
          />
        ))}
    </View>
  );
}

export function MemorySettings() {
  const { state } = useApplication();
  return <MemoryRecords key={state.accountId} />;
}

function MemoryRecords() {
  const { app, state } = useApplication();
  const { busy, run } = useAction();
  const project = state.snapshot?.projects.find(
    ({ id }) => id === state.snapshot?.activeProjectId,
  );
  const hasSession = Boolean(
    project?.messages.some(
      (message) =>
        message.conversationId === project.id &&
        message.deletedAt === undefined,
    ),
  );
  const unavailable = (value: MemoryScope) =>
    value === "project" ? !project : value === "session" && !hasSession;
  const [open, setOpen] = useState(false);
  const { memoryScope } = useLocalSearchParams<{ memoryScope?: string }>();
  const viewScope = scopes.find((item) => item === memoryScope) ?? "global";
  const setViewScope = (value: MemoryScope) =>
    router.setParams({ memoryScope: value });
  const [scope, setScope] = useState<MemoryScope>("global");
  const [type, setType] = useState<MemoryType>("user_preference");
  const [typeFilter, setTypeFilter] = useState<MemoryType | "all">("all");
  const [query, setQuery] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState("");
  const [targetProjectId, setTargetProjectId] = useState<string>();
  const visibleScope = unavailable(viewScope) ? "global" : viewScope;
  const records = (state.snapshot?.manualMemories ?? []).filter(
    (record) =>
      record.scope === visibleScope &&
      (visibleScope === "global" || record.projectId === project?.id) &&
      (typeFilter === "all" || record.memoryType === typeFilter) &&
      record.content.toLowerCase().includes(query.trim().toLowerCase()),
  );
  function close() {
    if (!busy) setOpen(false);
  }
  function create() {
    if (!state.accountId || unavailable(scope) || !content.trim()) return;
    const accountId = state.accountId;
    if (scope !== "global" && targetProjectId !== project?.id) {
      setError("当前项目已变化，请重新选择作用域。");
      return;
    }
    return run(async () => {
      try {
        setError("");
        await app.local.createManualMemory(
          {
            scope,
            memoryType: type,
            content,
            ...(scope !== "global" && { projectId: targetProjectId }),
          },
          accountId,
        );
        setViewScope(scope);
        setTypeFilter("all");
        setQuery("");
        setContent("");
        setOpen(false);
      } catch (failure) {
        setError(errorMessage(failure));
      }
    });
  }
  return (
    <>
      <Action
        primary
        label="新建记忆"
        disabled={!state.snapshot}
        onPress={() => {
          if (!content) {
            setScope(visibleScope);
            setType("user_preference");
            setTargetProjectId(project?.id);
          }
          setOpen(true);
        }}
      />
      <Label small muted>
        手动记忆保存在此设备的当前空间。
      </Label>
      <Field
        label="搜索记忆"
        placeholder="搜索记忆"
        hideLabel
        value={query}
        onChangeText={setQuery}
      />
      <View style={{ flexDirection: "row", gap: spacing.content }}>
        <MemoryChoice
          label="作用域"
          values={scopes}
          names={memoryScopes}
          value={visibleScope}
          onChange={setViewScope}
          unavailable={unavailable}
        />
        <MemoryChoice
          label="类型"
          values={["all", ...types]}
          names={{ all: "全部类型", ...memoryTypes }}
          value={typeFilter}
          onChange={setTypeFilter}
        />
      </View>
      {records.length === 0 ? (
        <Label muted>
          {query || typeFilter !== "all"
            ? "没有匹配的记忆"
            : "当前范围暂无记忆"}
        </Label>
      ) : (
        records.map((record) => (
          <Card key={record.id}>
            <Label>{record.content}</Label>
            <Label small muted>
              {memoryTypes[record.memoryType]} · 手动添加
            </Label>
          </Card>
        ))
      )}
      <Sheet
        title="新建记忆"
        centered
        open={open}
        onClose={close}
        footer={
          <View
            style={{
              flexDirection: "row",
              justifyContent: "flex-end",
              gap: spacing.controls,
            }}
          >
            <Action label="取消" disabled={busy} onPress={close} />
            <Action
              primary
              label="新建"
              disabled={!content.trim() || unavailable(scope)}
              busy={busy}
              onPress={() => void create()}
            />
          </View>
        }
      >
        <View style={{ flexDirection: "row", gap: spacing.content }}>
          <MemoryChoice
            label="作用域"
            values={scopes}
            names={memoryScopes}
            value={scope}
            onChange={(next) => {
              setScope(next);
              setTargetProjectId(project?.id);
            }}
            unavailable={unavailable}
            disabled={busy}
          />
          <MemoryChoice
            label="类型"
            values={types}
            names={memoryTypes}
            value={type}
            onChange={setType}
            disabled={busy}
          />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Label small muted>
            记忆内容
          </Label>
          <Label small muted>
            {content.length} / {MEMORY_LIMIT}
          </Label>
        </View>
        <Field
          label="记忆内容"
          hideLabel
          placeholder="写下一条稳定的偏好、习惯或约束…"
          multiline
          numberOfLines={5}
          editable={!busy}
          maxLength={MEMORY_LIMIT}
          value={content}
          onChangeText={setContent}
        />
        <Label small muted>
          仅保存确认的记忆内容。请勿记录密钥或密码。
        </Label>
        {error && <Label danger>{error}</Label>}
      </Sheet>
    </>
  );
}
