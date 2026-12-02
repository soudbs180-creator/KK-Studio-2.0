import { radii, typography } from "./geometry.ts";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useTheme } from "./theme.tsx";
import { Action, Label } from "./primitives.tsx";

export function Sheet({
  title,
  open,
  onClose,
  children,
  side = false,
  centered = false,
  size = "large",
  controls,
  onExpand,
  footer,
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  side?: boolean;
  centered?: boolean;
  size?: "compact" | "medium" | "large" | "full";
  controls?: ReactNode;
  onExpand?: () => void;
  footer?: ReactNode;
}) {
  const t = useTheme(),
    insets = useSafeAreaInsets(),
    { width, height } = useWindowDimensions();
  const fixed = controls != null && !side;
  const [viewport, setViewport] = useState<{
    bottom: number;
    height: number;
  }>();
  const grabStart = useRef(0);
  useEffect(() => {
    if (Platform.OS !== "web" || !open || !fixed) return;
    const visible = window.visualViewport;
    if (!visible) return;
    const measure = () =>
      setViewport(
        visible.scale === 1
          ? {
              height: visible.height,
              bottom: Math.max(
                0,
                document.documentElement.clientHeight -
                  visible.height -
                  visible.offsetTop,
              ),
            }
          : undefined,
      );
    measure();
    visible.addEventListener("resize", measure);
    visible.addEventListener("scroll", measure);
    return () => {
      visible.removeEventListener("resize", measure);
      visible.removeEventListener("scroll", measure);
    };
  }, [open, fixed]);
  const bottom = fixed ? (viewport?.bottom ?? 0) : 0;
  const available = Math.max(
      0,
      (fixed && viewport ? Math.min(height, viewport.height) : height) -
        insets.top -
        12,
    ),
    ratio = { compact: 0.4, medium: 0.6, large: 0.8, full: 1 }[size];
  return (
    <Modal
      transparent
      visible={open}
      animationType="none"
      onRequestClose={() => {
        if (fixed && Keyboard.isVisible()) Keyboard.dismiss();
        else onClose();
      }}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: t.overlay,
          justifyContent: side
            ? "flex-start"
            : centered
              ? "center"
              : "flex-end",
          alignItems: side ? "stretch" : "center",
          flexDirection: side ? "row" : "column",
          paddingBottom: bottom,
        }}
      >
        <Pressable
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onPress={onClose}
          style={{ position: "absolute", top: 0, right: 0, left: 0, bottom: 0 }}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          enabled={!fixed || Platform.OS === "ios"}
          style={
            side
              ? { width: Math.min(400, width - 64), height: "100%" }
              : {
                  maxHeight: centered ? available - 16 : available * ratio,
                  width: Math.min(
                    centered ? 560 : 720,
                    width - insets.left - insets.right - (centered ? 32 : 0),
                  ),
                  ...(fixed && {
                    height: Math.min(available, height * ratio),
                    maxHeight: available,
                    flexShrink: 1,
                  }),
                }
          }
        >
          <SafeAreaView
            accessibilityViewIsModal
            onAccessibilityEscape={onClose}
            edges={
              side ? ["top", "bottom", "left"] : centered ? [] : ["bottom"]
            }
            style={{
              backgroundColor: fixed || centered ? t.surface : t.raised,
              borderTopLeftRadius: side ? 0 : radii.panel,
              borderTopRightRadius: side ? 0 : radii.panel,
              ...(centered && { borderRadius: radii.card }),
              borderWidth: 1,
              borderColor: t.subtleBorder,
              flexShrink: 1,
              ...(fixed && { flex: 1, minHeight: 0 }),
              height: side ? "100%" : undefined,
            }}
          >
            {!side && !centered && (
              <Pressable
                accessible={onExpand != null}
                disabled={onExpand == null}
                accessibilityRole={onExpand ? "button" : undefined}
                accessibilityLabel={onExpand ? "展开模型选择" : undefined}
                hitSlop={onExpand ? { top: 12, bottom: 16 } : undefined}
                onPress={onExpand}
                onTouchStart={({ nativeEvent }) => {
                  grabStart.current =
                    nativeEvent.changedTouches[0]?.pageY ?? nativeEvent.pageY;
                }}
                onTouchEnd={({ nativeEvent }) => {
                  const endY =
                    nativeEvent.changedTouches[0]?.pageY ?? nativeEvent.pageY;
                  if (grabStart.current - endY >= 24) onExpand?.();
                }}
                style={{ alignItems: "center", paddingTop: 12 }}
              >
                <View
                  style={{
                    width: 36,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: t.controlBorder,
                  }}
                />
              </Pressable>
            )}
            <View
              style={{
                paddingHorizontal: fixed ? 16 : 20,
                paddingVertical: fixed ? 2 : 8,
                minHeight: fixed ? 48 : 64,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Label
                  title
                  selectable={false}
                  style={side ? typography.pageTitle : undefined}
                >
                  {title}
                </Label>
              </View>
              <Action
                compact
                quiet
                iconOnly
                icon="close"
                label="关闭面板"
                onPress={onClose}
              />
            </View>
            {controls}
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                gap: side || fixed ? 4 : 12,
                paddingHorizontal: side ? 12 : fixed ? 16 : 20,
                paddingBottom: fixed ? 8 : 16,
              }}
              style={fixed ? { flex: 1, minHeight: 0 } : { flexShrink: 1 }}
            >
              {children}
            </ScrollView>
            {footer && (
              <View
                style={{
                  paddingHorizontal: 16,
                  paddingTop: fixed ? 4 : 16,
                  paddingBottom: fixed ? 4 : Math.max(insets.bottom, 16),
                  borderTopWidth: 1,
                  borderColor: t.border,
                }}
              >
                {footer}
              </View>
            )}
          </SafeAreaView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
