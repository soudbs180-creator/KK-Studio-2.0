import { useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { mobilePath } from "../application/mobileRoutes.ts";
import { useApplication } from "../application/AppProvider.tsx";
import { PhoneMenu } from "../screens/PhoneMenu.tsx";
import { Action } from "./Action.tsx";
import { Icon, type IconName } from "./Icon.tsx";
import { Label } from "./Label.tsx";
import { phoneCreation as layout, spacing, typography } from "./geometry.ts";
import { useTheme } from "./theme.tsx";
import { useAction } from "./useAction.ts";

const tabs = [
  ["landing", "创作", "layoutGrid"],
  ["projects", "项目", "folder"],
  ["assets", "资产", "image"],
  ["settings", "我的", "user"],
] as const;
export type PhoneTab = (typeof tabs)[number][0];

export function PhoneHeader({
  title,
  back = false,
  backPlate = false,
  creation = false,
  action,
}: {
  title: string;
  back?: boolean;
  backPlate?: boolean;
  creation?: boolean;
  action?: React.ReactNode;
}) {
  const colors = useTheme(),
    [menu, setMenu] = useState(false);
  return (
    <View
      style={{
        paddingHorizontal: spacing.page,
        gap: creation ? layout.titleGap : spacing.content,
        paddingBottom: creation ? 0 : spacing.controls,
      }}
    >
      <View
        style={{
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          gap: creation ? spacing.page : spacing.content,
        }}
      >
        {back ? (
          <PhoneHeaderButton
            round={backPlate}
            icon="back"
            label="返回"
            onPress={() =>
              router.canGoBack()
                ? router.back()
                : router.replace(mobilePath("landing"))
            }
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="打开菜单"
            onPress={() => setMenu(true)}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.phoneSurface,
            }}
          >
            <Label title>K</Label>
          </Pressable>
        )}
        <View style={{ flex: 1 }} />
        {!back && (
          <PhoneHeaderButton
            round={creation}
            icon="search"
            label="搜索"
            onPress={() => router.push(mobilePath("search"))}
          />
        )}
        {action ?? (
          <PhoneHeaderButton
            round={creation}
            icon="more"
            label="更多"
            onPress={() => setMenu(true)}
          />
        )}
      </View>
      <Label title style={{ fontSize: 24, lineHeight: 40, fontWeight: "700" }}>
        {title}
      </Label>
      {menu && <PhoneMenu open={menu} onClose={() => setMenu(false)} />}
    </View>
  );
}

function PhoneHeaderButton({
  round,
  icon,
  label,
  onPress,
}: {
  round: boolean;
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  const t = useTheme();
  if (!round)
    return (
      <Action
        compact
        quiet
        iconOnly
        icon={icon}
        label={label}
        onPress={onPress}
      />
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        width: layout.control,
        height: layout.control,
        borderRadius: layout.control / 2,
        backgroundColor: t.phoneSurface,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon name={icon} />
    </Pressable>
  );
}

export function PhoneDock({
  active,
  showCreate = active !== "projects",
  inset = true,
}: {
  active?: PhoneTab;
  showCreate?: boolean;
  inset?: boolean;
}) {
  const t = useTheme(),
    { app } = useApplication(),
    { busy, run } = useAction(),
    { height } = useWindowDimensions();
  if (height < 480) return null;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: layout.navGap,
        paddingHorizontal: inset ? spacing.page : 0,
        paddingVertical: inset ? 6 : 0,
        width: "100%",
        maxWidth: 720,
        alignSelf: "center",
      }}
    >
      <View
        testID="phone-navigation"
        style={{
          flex: 1,
          height: layout.navHeight,
          paddingHorizontal: 7,
          borderWidth: 1,
          borderColor: t.phoneDivider,
          borderRadius: layout.navHeight / 2,
          backgroundColor: t.phoneSurface,
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        {tabs.map(([route, label, icon]) => (
          <Pressable
            key={route}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: route === active }}
            aria-selected={route === active}
            onPress={() => router.navigate(mobilePath(route))}
            style={{
              flex: 1,
              minHeight: layout.navItemHeight,
              borderRadius: layout.navItemHeight / 2,
              justifyContent: "center",
              alignItems: "center",
              gap: 4,
              backgroundColor:
                active === route ? t.phoneSelection : "transparent",
            }}
          >
            <Icon
              name={icon}
              size={20}
              color={active === route ? t.text : t.muted}
            />
            <Label
              muted={active !== route}
              selectable={false}
              style={{
                ...typography.caption,
                fontWeight: active === route ? "600" : "400",
              }}
            >
              {label}
            </Label>
          </Pressable>
        ))}
      </View>
      {showCreate && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="新创作"
          disabled={busy}
          onPress={() =>
            void run(async () => {
              await app.createProject("新创作");
              router.navigate(mobilePath("landing"));
            })
          }
          style={{
            width: layout.navHeight,
            height: layout.navHeight,
            borderRadius: layout.navHeight / 2,
            backgroundColor: t.phoneSurface,
            borderWidth: 1,
            borderColor: t.phoneDivider,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name="plus" />
        </Pressable>
      )}
    </View>
  );
}

export function PhoneLink({
  title,
  detail,
  onPress,
  disabled = false,
  compact = false,
}: {
  title: string;
  detail?: string;
  onPress: () => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={detail}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: spacing.controls,
        minHeight: compact ? 56 : 64,
        opacity: disabled ? 0.4 : 1,
        borderRadius: 14,
        backgroundColor: pressed ? t.selected : t.phoneSurface,
      })}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Label>{title}</Label>
        {detail && (
          <Label muted small>
            {detail}
          </Label>
        )}
      </View>
      <View style={{ transform: [{ rotate: "-90deg" }] }}>
        <Icon name="chevron" size={18} />
      </View>
    </Pressable>
  );
}
