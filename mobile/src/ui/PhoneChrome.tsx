import { useState } from "react";
import { Image, Pressable, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { mobilePath } from "../application/mobileRoutes.ts";
import { useApplication } from "../application/AppProvider.tsx";
import { PhoneMenu } from "../screens/PhoneMenu.tsx";
import { Action } from "./Action.tsx";
import { Icon } from "./Icon.tsx";
import { Label } from "./Label.tsx";
import { useTheme } from "./theme.tsx";
import { useAction } from "./useAction.ts";

const tabs = [
  ["landing", "创作", "sparkles"],
  ["projects", "项目", "folder"],
  ["assets", "资产", "image"],
  ["settings", "我的", "user"],
] as const;
export type PhoneTab = (typeof tabs)[number][0];

export function PhoneHeader({
  title,
  back = false,
  backPlate = false,
  action,
}: {
  title: string;
  back?: boolean;
  backPlate?: boolean;
  action?: React.ReactNode;
}) {
  const colors = useTheme(),
    [menu, setMenu] = useState(false);
  return (
    <View style={{ paddingHorizontal: 16, gap: 12, paddingBottom: 8 }}>
      <View
        style={{
          minHeight: 52,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
        }}
      >
        {back ? (
          <Action
            compact
            iconOnly
            quiet
            icon="back"
            label="返回"
            style={backPlate ? { backgroundColor: colors.phoneSurface, borderRadius: 24 } : undefined}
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
          <Action
            compact
            quiet
            iconOnly
            icon="search"
            label="搜索"
            onPress={() => router.push(mobilePath("search"))}
          />
        )}
        {action ?? (
          <Action
            compact
            quiet
            iconOnly
            icon="more"
            label="更多"
            onPress={() => setMenu(true)}
          />
        )}
      </View>
      <Label title style={{ fontSize: 24, lineHeight: 34, fontWeight: "700" }}>
        {title}
      </Label>
      {menu && <PhoneMenu open={menu} onClose={() => setMenu(false)} />}
    </View>
  );
}

export function PhoneDock({ active }: { active: PhoneTab }) {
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
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 6,
        width: "100%",
        maxWidth: 720,
        alignSelf: "center",
      }}
    >
      <View
        style={{
          flex: 1,
          padding: 4,
          borderRadius: 32,
          backgroundColor: t.phoneSurface,
          flexDirection: "row",
        }}
      >
        {tabs.map(([route, label, icon]) => (
          <Pressable
            key={route}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: route === active }}
            onPress={() => {
              if (route !== active) router.navigate(mobilePath(route));
            }}
            style={{
              flex: 1,
              minHeight: 52,
              borderRadius: 26,
              justifyContent: "center",
              alignItems: "center",
              gap: 2,
              backgroundColor: active === route ? t.selected : "transparent",
            }}
          >
            {icon === "user" ? (
              <Image
                source={require("../../assets/pen/user.png")}
                style={{ width: 22, height: 22, tintColor: t.text }}
              />
            ) : (
              <Icon name={icon} size={22} />
            )}
            <Label small selectable={false}>
              {label}
            </Label>
          </Pressable>
        ))}
      </View>
      {active !== "projects" && (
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
            width: 52,
            height: 52,
            borderRadius: 26,
            backgroundColor: t.text,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name="plus" size={24} color={t.background} />
        </Pressable>
      )}
    </View>
  );
}

export function PhoneLink({
  title,
  detail,
  onPress,
}: {
  title: string;
  detail?: string;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={detail}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 10,
        minHeight: 64,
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
