import { PhoneDock, PhoneHeader, PhoneLink } from "../ui/PhoneChrome.tsx";
import { mobilePath } from "../application/mobileRoutes.ts";
import { ScrollView } from "react-native";
import { useState } from "react";
import { router } from "expo-router";
import { useApplication } from "../application/AppProvider.tsx";
import type { SearchResult } from "../application/localSearch.ts";
import {
  Action,
  Card,
  Content,
  Empty,
  Field,
  Screen,
} from "../ui/primitives.tsx";
import { searchLabels } from "../ui/localLabels.ts";
import { useAction } from "../ui/useAction.ts";
import { spacing } from "../ui/geometry.ts";
export default function SearchScreen() {
  const { app, state } = useApplication(),
    { busy, run } = useAction(),
    [query, setQuery] = useState(""),
    [kind, setKind] = useState<SearchResult["kind"]>();
  const results = app.local.search(query),
    visible = results.filter((r) => !kind || r.kind === kind),
    scope = state.accountId!;
  async function locate(result: SearchResult) {
    if (app.context().accountId !== scope) throw new Error("会话已变化。");
    if (result.kind === "project") {
      await app.openProject(result.id);
      if (app.getState().accountId === scope)
        router.push(mobilePath("landing"));
    } else if (result.kind === "asset")
      router.push(mobilePath("asset-detail", result.id));
    else if (result.kind === "task")
      router.push(mobilePath("task-detail", result.id));
    else if (result.kind === "library")
      router.push(mobilePath("library-item", result.id));
    else router.push(mobilePath("message-detail", result.id));
  }
  return (
    <Screen keyboard>
      <PhoneHeader title="搜索" back />
      <Content gap={spacing.page}>
        <Field
          hideLabel
          leadingIcon="search"
          placeholder="搜索项目、资产和创作记录"
          label="搜索当前账号的设备内容"
          value={query}
          onChangeText={setQuery}
          maxLength={256}
          returnKeyType="search"
          style={{ minHeight: 48 }}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ gap: 8, alignItems: "center" }}
        >
          <Action
            compact
            selected={!kind}
            label="全部"
            onPress={() => setKind(undefined)}
          />
          {(Object.keys(searchLabels) as SearchResult["kind"][]).map((k) => (
            <Action
              key={k}
              compact
              selected={kind === k}
              label={searchLabels[k]}
              onPress={() => setKind(k)}
            />
          ))}
        </ScrollView>
        {!visible.length && (
          <Empty
            illustrated
            title={query.trim() ? "没有匹配内容" : "搜索你的内容"}
            description="在本机搜索项目、消息与资产，不发送给模型。"
          >
            <Action
              primary
              label="浏览项目"
              onPress={() => router.push(mobilePath("projects"))}
            />
          </Empty>
        )}
        {visible.length > 0 && (
          <Card style={{ padding: 0, gap: 0 }}>
            {visible.map((result) => (
              <PhoneLink
                key={`${result.kind}:${result.id}`}
                compact
                title={result.title}
                detail={[
                  ...new Set(
                    [searchLabels[result.kind], result.snippet].filter(Boolean),
                  ),
                ].join(" · ")}
                disabled={busy}
                onPress={() => void run(() => locate(result))}
              />
            ))}
          </Card>
        )}
      </Content>
      <PhoneDock />
    </Screen>
  );
}
