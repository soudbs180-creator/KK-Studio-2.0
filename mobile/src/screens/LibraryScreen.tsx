import { PhoneDock, PhoneHeader, PhoneLink } from "../ui/PhoneChrome.tsx";
import { mobilePath } from "../application/mobileRoutes.ts";
import { useState } from "react";
import { ScrollView } from "react-native";
import { router } from "expo-router";
import { useApplication } from "../application/AppProvider.tsx";
import type { LibraryImportPlan } from "../application/localWorkflows.ts";
import {
  pickPortableJson,
  sharePortableText,
} from "../application/portableFiles";
import {
  Action,
  Card,
  Content,
  Empty,
  Field,
  Label,
  Row,
  Screen,
} from "../ui/primitives.tsx";
import { Sheet } from "../ui/Sheet.tsx";
import { libraryLabels } from "../ui/localLabels.ts";
import { useAction } from "../ui/useAction.ts";
import type { MobileLibraryInput } from "../core/mobileModel.ts";
import { spacing } from "../ui/geometry.ts";
export default function LibraryScreen() {
  const { app, state } = useApplication(),
    { busy, run } = useAction(),
    [tools, setTools] = useState(false),
    [query, setQuery] = useState(""),
    [kind, setKind] = useState<MobileLibraryInput["kind"]>(),
    [plan, setPlan] = useState<LibraryImportPlan>();
  const entries = state.snapshot?.library ?? [],
    visible = entries.filter(
      (e) =>
        (!kind || e.kind === kind) &&
        `${e.name}\n${e.content}`.toLowerCase().includes(query.toLowerCase()),
    );
  return (
    <Screen>
      <PhoneHeader title="创作库" back />
      <Content gap={spacing.page}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{
            gap: spacing.controls,
            alignItems: "center",
          }}
        >
          <Action
            compact
            selected={!kind}
            primary={!kind}
            label="全部"
            onPress={() => setKind(undefined)}
          />
          {(Object.keys(libraryLabels) as MobileLibraryInput["kind"][]).map(
            (k) => (
              <Action
                compact
                key={k}
                selected={kind === k}
                label={libraryLabels[k]}
                onPress={() => setKind(k)}
              />
            ),
          )}
          <Action
            compact
            iconOnly
            icon="sliders"
            label="管理创作库"
            onPress={() => setTools(true)}
          />
        </ScrollView>
        {!visible.length && (
          <Empty
            decorativeMark={false}
            title={entries.length ? "没有匹配条目" : "还没有创作条目"}
            description="提示词、模板、角色说明与 Skill 指令。"
          >
            <Action
              primary
              label="新建条目"
              onPress={() => router.push(mobilePath("library-new"))}
            />
          </Empty>
        )}
        {visible.length > 0 && (
          <Action
            primary
            label="新建条目"
            onPress={() => router.push(mobilePath("library-new"))}
          />
        )}
        {visible.map((entry) => (
          <Card key={entry.id}>
            <Label title>{entry.name}</Label>
            <Label muted small>
              {libraryLabels[entry.kind]} · 版本 {entry.revision}
            </Label>
            <Label muted>{entry.content.slice(0, 140)}</Label>
            <Action
              label="预览与使用"
              onPress={() => router.push(mobilePath("library-item", entry.id))}
            />
          </Card>
        ))}
        <PhoneLink
          title="资料管理"
          detail="导入先预检；条目不会授予工具执行权限。"
          onPress={() => setTools(true)}
        />
      </Content>
      <PhoneDock active="assets" showCreate />
      <Sheet
        title="搜索与管理创作库"
        open={tools}
        onClose={() => setTools(false)}
      >
        <Label muted small>
          提示词、模板、角色说明和 Skill
          指令保存在此账号设备空间。它们是文字，不带工具执行授权。
        </Label>
        <Row>
          {(Object.keys(libraryLabels) as MobileLibraryInput["kind"][]).map(
            (k) => (
              <Action
                key={k}
                compact
                selected={kind === k}
                label={libraryLabels[k]}
                onPress={() => {
                  setKind(k);
                  setTools(false);
                }}
              />
            ),
          )}
        </Row>
        <Field label="搜索创作库" value={query} onChangeText={setQuery} />
        <Row>
          <Action
            label="导入库文件"
            busy={busy}
            onPress={() =>
              void run(async () => {
                const ctx = app.context(),
                  payload = await pickPortableJson();
                if (payload === null) return;
                const checked = await app.local.preflightLibrary(
                  payload,
                  ctx.accountId,
                );
                if (app.valid(ctx)) {
                  setTools(false);
                  setPlan(checked);
                }
              })
            }
          />
          <Action
            label="导出整个库"
            disabled={!entries.length}
            busy={busy}
            onPress={() =>
              void run(async () => {
                const ctx = app.context(),
                  payload = await app.local.exportLibrary(
                    undefined,
                    ctx.accountId,
                  );
                if (app.valid(ctx))
                  await sharePortableText(
                    payload,
                    "kk-library.json",
                    () => app.valid(ctx),
                    "application/json",
                  );
              })
            }
          />
        </Row>
        <Action label="完成" onPress={() => setTools(false)} />
      </Sheet>
      <Sheet
        title="导入创作库"
        open={Boolean(plan)}
        onClose={() => setPlan(undefined)}
      >
        <Label>
          预检通过：{plan?.entryCount}{" "}
          个条目。将创建独立记录，不覆盖原条目或携带连接凭据。
        </Label>
        <Label muted>
          {plan?.kinds.map((k) => libraryLabels[k]).join("、")}
        </Label>
        <Action
          primary
          label="确认导入独立条目"
          busy={busy}
          onPress={() =>
            void run(async () => {
              await app.local.importLibrary(plan!);
              setPlan(undefined);
            })
          }
        />
      </Sheet>
    </Screen>
  );
}
