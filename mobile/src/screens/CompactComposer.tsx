import type { ReactNode } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { Icon, type IconName } from "../ui/Icon.tsx";
import { Label } from "../ui/Label.tsx";
import {
  phoneCreation as layout,
  radii,
  spacing,
  typography,
} from "../ui/geometry.ts";
import { useTheme } from "../ui/theme.tsx";

export const creationPlaceholder = "写下想法，开始一次创作…";

export function CompactComposer({
  children,
  model,
  mode,
  onAdd,
  onModel,
  onExtensions,
  onMode,
  onSend,
  onVoice,
  uploadLabel = "上传",
  recording = false,
  blocked = true,
  busy = false,
}: {
  children: ReactNode;
  model?: string;
  uploadLabel?: string;
  mode: string;
  onAdd: () => void;
  onModel: () => void;
  onExtensions: () => void;
  onMode: () => void;
  onSend?: () => void;
  onVoice?: () => void;
  recording?: boolean;
  blocked?: boolean;
  busy?: boolean;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const narrow = width < 360;
  const gap = narrow ? 2 : 4;
  return (
    <View
      testID="phone-compact-composer"
      style={{
        borderWidth: 1,
        borderColor: t.phoneDivider,
        borderRadius: layout.composerRadius,
        backgroundColor: t.phoneSurface,
        minHeight: layout.composerHeight,
        paddingTop: 17,
        paddingBottom: 7,
        paddingHorizontal: 7,
        justifyContent: "space-between",
        gap: spacing.controls,
      }}
    >
      <View style={{ paddingHorizontal: spacing.controls, minHeight: 48 }}>
        {children}
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap,
            flexShrink: 1,
          }}
        >
          <View style={{ marginRight: narrow ? 0 : 4 }}>
            <CompactIcon
              name="plus"
              label={uploadLabel}
              disabled={busy}
              onPress={onAdd}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              model ? `当前模型：${model}，选择模型` : "选择模型"
            }
            disabled={busy}
            onPress={onModel}
            style={{
              width: narrow ? 80 : 100,
              minHeight: layout.control,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap,
            }}
          >
            <Label
              muted
              numberOfLines={1}
              selectable={false}
              style={typography.supporting}
            >
              {model || "选择模型"}
            </Label>
            <Icon name="chevron" size={12} color={t.muted} />
          </Pressable>
          <CompactIcon
            name="extensions"
            label="扩展选择"
            disabled={busy}
            onPress={onExtensions}
          />
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: narrow ? 2 : spacing.controls,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="参数选项"
            disabled={busy}
            onPress={onMode}
            style={{
              width: narrow ? 48 : 58,
              minHeight: layout.control,
              borderRadius: radii.control,
              backgroundColor: t.phoneRaised,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Label
              selectable={false}
              style={{ ...typography.caption, fontWeight: "600" }}
            >
              {mode}
            </Label>
          </Pressable>
          <View aria-disabled={blocked && !recording}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={recording ? "关闭语音输入" : "发送"}
              accessibilityHint={
                onVoice && !recording ? "长按开启语音输入" : undefined
              }
              accessibilityState={{ disabled: blocked && !recording }}
              accessibilityActions={
                onVoice
                  ? [{ name: "longpress", label: "开启语音输入" }]
                  : undefined
              }
              onAccessibilityAction={({ nativeEvent }) => {
                if (nativeEvent.actionName === "longpress") onVoice?.();
              }}
              onPress={recording ? onVoice : blocked ? undefined : onSend}
              onLongPress={onVoice}
              style={{
                ...touchCell,
                borderRadius: layout.control / 2,
                backgroundColor:
                  blocked && !recording ? t.phoneSelection : t.text,
              }}
            >
              <Icon
                name={recording ? "microphone" : "send"}
                color={blocked && !recording ? t.tertiary : t.phoneSurface}
              />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const touchCell = {
  width: layout.control,
  height: layout.control,
  alignItems: "center",
  justifyContent: "center",
} as const;

function CompactIcon({
  name,
  label,
  onPress,
  disabled,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={touchCell}
    >
      <Icon name={name} size={16} color={t.muted} />
    </Pressable>
  );
}
