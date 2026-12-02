import type { ComponentProps, ReactNode, RefObject } from "react";
import { Pressable, TextInput, View } from "react-native";
import type { CreationDraft } from "@kk-studio/creation-contracts";
import { Label } from "../ui/primitives.tsx";
import { useTheme, touchTarget } from "../ui/theme.tsx";
import { ComposerIcon, ComposerToolbar } from "./ComposerToolbar.tsx";
import { CompactComposer, creationPlaceholder } from "./CompactComposer.tsx";
import { typography } from "../ui/geometry.ts";

export function ComposerSurface({
  compact,
  attachments,
  inputRef,
  input,
  toolbar,
}: {
  compact: boolean;
  attachments: ReactNode;
  inputRef: ComponentProps<typeof ComposerInput>["input"];
  input: Omit<ComponentProps<typeof ComposerInput>, "input">;
  toolbar: ComponentProps<typeof ComposerToolbar>;
}) {
  const t = useTheme();
  const { draft, active, expanded } = input;
  if (compact) {
    const mode =
      draft.kind === "text"
        ? draft.approvalMode === "auto"
          ? "自动"
          : "询问"
        : "参数";
    return (
      <CompactComposer
        model={toolbar.model}
        mode={mode}
        onAdd={toolbar.onAdd}
        onModel={toolbar.onModel}
        onExtensions={toolbar.onExtensions}
        onMode={toolbar.onParameters}
        onSend={toolbar.onSend}
        onVoice={
          toolbar.running || toolbar.busy || toolbar.voiceDisabled
            ? undefined
            : toolbar.onVoice
        }
        recording={toolbar.voiceState !== "off"}
        blocked={!toolbar.running && toolbar.blocked}
        busy={toolbar.busy}
      >
        {attachments}
        <TextInput
          ref={inputRef}
          multiline
          accessibilityLabel={
            draft.kind === "image" ? "描述想生成的图片" : "创作输入"
          }
          placeholder={
            draft.kind === "image"
              ? "描述想生成或修改的图片…"
              : creationPlaceholder
          }
          value={draft.prompt}
          onChangeText={input.onChange}
          placeholderTextColor={t.muted}
          selectionColor={t.accent}
          cursorColor={t.accent}
          underlineColorAndroid="transparent"
          textAlignVertical="top"
          style={{
            ...typography.body,
            color: t.text,
            padding: 0,
            height: expanded ? 132 : 48,
          }}
        />
      </CompactComposer>
    );
  }
  return (
    <View
      style={{
        backgroundColor: t.input,
        borderRadius: 32,
        padding: active ? 12 : 4,
        borderWidth: 1,
        borderColor: t.subtleBorder,
        boxShadow: "0px 2px 4px rgba(0,0,0,0.06)",
        gap: 8,
      }}
    >
      {attachments}
      <ComposerInput {...input} input={inputRef} />
      <ComposerToolbar {...toolbar} />
    </View>
  );
}

export function ComposerInput({
  draft,
  input,
  active,
  expanded,
  onChange,
  onFocus,
  onModel,
  onExpand,
}: {
  draft: CreationDraft;
  input: RefObject<TextInput | null>;
  active: boolean;
  expanded: boolean;
  onChange: (prompt: string) => void;
  onFocus: () => void;
  onModel: () => void;
  onExpand: () => void;
}) {
  const t = useTheme();
  return (
    <>
      {Boolean(draft.model) && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`切换模型：${draft.model}`}
          onPress={onModel}
          style={{ minHeight: touchTarget, justifyContent: "center" }}
        >
          <Label small muted numberOfLines={1}>
            {draft.model}
          </Label>
        </Pressable>
      )}
      <View
        style={{
          flexDirection: "row",
          alignItems: active ? "flex-start" : "center",
          gap: 4,
        }}
      >
        <TextInput
          ref={input}
          multiline
          accessibilityLabel={
            draft.kind === "image" ? "描述想生成的图片" : "创作输入"
          }
          placeholder={
            draft.kind === "image"
              ? "描述想生成或修改的图片…"
              : "与 KK Design 对话"
          }
          value={draft.prompt}
          onChangeText={onChange}
          onFocus={onFocus}
          placeholderTextColor={t.tertiary}
          selectionColor={t.accent}
          cursorColor={t.accent}
          underlineColorAndroid="transparent"
          textAlignVertical="top"
          style={{
            flex: 1,
            minWidth: 0,
            color: t.text,
            fontSize: 16,
            lineHeight: 24,
            minHeight: touchTarget,
            paddingVertical: active ? 4 : 8,
            paddingHorizontal: active ? 0 : 4,
            maxHeight: expanded ? 240 : 132,
          }}
        />
        <ComposerIcon
          name="more"
          label={expanded ? "收起输入" : "展开输入"}
          onPress={onExpand}
        />
      </View>
    </>
  );
}
