import { router, useLocalSearchParams } from "expo-router";
import { mobilePath } from "../application/mobileRoutes.ts";
import { useApplication } from "../application/AppProvider.tsx";
import { Card, Content, Header, Label, Screen } from "../ui/primitives.tsx";
import { PhoneDock, PhoneHeader, PhoneLink } from "../ui/PhoneChrome.tsx";
import { GeneralSettings } from "./settings/GeneralSettings.tsx";
import { AccountStorageSettings } from "./settings/AccountStorageSettings.tsx";
import { AccessSettings } from "./settings/AccessSettings.tsx";
import { AdvancedSettings } from "./settings/AdvancedSettings.tsx";

const groups = [
  [["account", "个人资料", "本地创作可用"]],
  [
    ["general", "通用设置", "外观与语言"],
    ["connections", "模型连接", "管理你的连接"],
    ["storage", "数据与存储", "备份、恢复与缓存"],
  ],
  [
    ["security", "安全与隐私", "权限与凭据"],
    ["extensions", "扩展与工具", "Skills、插件与 MCP"],
    ["memory", "记忆管理", "项目与个人记忆"],
    ["network", "网络与代理", "代理、诊断与超时"],
    ["updates", "软件更新", "版本与更新状态"],
    ["usage", "套餐与用量", "计费与本机任务记录"],
  ],
] as const;
export default function SettingsScreen() {
  const { app, state } = useApplication();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const selected = groups.flat().find((row) => row[0] === section);
  function open(key: string) {
    if (key === "extensions") return router.push(mobilePath("skills"));
    if (key === "connections") return router.push(mobilePath("connections"));
    router.push({ pathname: mobilePath("settings"), params: { section: key } });
  }
  if (!selected)
    return (
      <Screen>
        <PhoneHeader title="我的" />
        <Content>
          {groups.map((group) => (
            <Card
              key={group[0][0]}
              style={{ padding: 0, gap: 0, overflow: "hidden" }}
            >
              {group.map(([key, title, detail]) => (
                <PhoneLink
                  key={key}
                  title={title}
                  detail={
                    key === "account"
                      ? state.auth === "local"
                        ? "未登录 · 本地创作可用"
                        : (state.user?.displayName ?? "个人资料")
                      : detail
                  }
                  onPress={() => open(key)}
                />
              ))}
            </Card>
          ))}
        </Content>
        <PhoneDock active="settings" />
      </Screen>
    );
  return (
    <Screen>
      <Header title={selected[1]} back />
      <Content settings>
        {section === "general" && <GeneralSettings />}
        {(section === "account" || section === "storage") && (
          <AccountStorageSettings section={section} />
        )}
        {(section === "memory" || section === "network") && (
          <AccessSettings section={section} />
        )}
        {(section === "security" || section === "updates") && (
          <AdvancedSettings section={section} />
        )}
        {section === "usage" && (
          <Card quiet>
            <Label title>本机统计</Label>
            <Label>
              {state.snapshot?.projects.length ?? 0} 个项目 ·{" "}
              {app.allTasks().length} 个任务
            </Label>
            <Label muted small>
              当前设备没有供应商账户账单。
            </Label>
            <PhoneLink
              title="任务与结果"
              onPress={() => router.push(mobilePath("tasks"))}
            />
          </Card>
        )}
        {section === "connections" && <AccessSettings section="models" />}
        {section === "extensions" && <AccessSettings section="extensions" />}
      </Content>
    </Screen>
  );
}
