import { PhoneHeader } from "../ui/PhoneChrome.tsx";
import { mobilePath } from "../application/mobileRoutes.ts";
import { View, ScrollView } from "react-native";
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
  Label,
  Screen,
} from "../ui/primitives.tsx";
import { searchLabels } from "../ui/localLabels.ts";
import { useAction } from "../ui/useAction.ts";
export default function SearchScreen() {
  const { app, state } = useApplication(),
    { busy, run } = useAction(),
    [input, setInput] = useState(""),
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
      <Content>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Field
              hideLabel
              placeholder="搜索项目、资产和创作记录"
              label="搜索当前账号的设备内容"
              value={input}
              onChangeText={setInput}
              maxLength={256}
              onSubmitEditing={() => setQuery(input)}
              returnKeyType="search"
            />
          </View>
          <Action
            compact
            iconOnly
            icon="search"
            label="搜索"
            disabled={!input.trim()}
            onPress={() => setQuery(input)}
          />
        </View>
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
            title={query ? "没有匹配内容" : "找到需要的内容"}
            description="当前账户设备内搜索；最多 100 条，不发送给模型。"
          >
            <Action
              primary
              label="浏览项目"
              onPress={() => router.push(mobilePath("projects"))}
            />
          </Empty>
        )}
        {visible.map((result) => (
          <Card key={`${result.kind}:${result.id}`}>
            <Label title>{result.title}</Label>
            <Label muted small>
              {searchLabels[result.kind]}
            </Label>
            <Label>{result.snippet}</Label>
            <Action
              label="打开此记录"
              busy={busy}
              onPress={() => void run(() => locate(result))}
            />
          </Card>
        ))}
      </Content>
    </Screen>
  );
}
