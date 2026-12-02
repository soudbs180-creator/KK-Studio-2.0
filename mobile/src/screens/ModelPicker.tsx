import { mobileProviderConnections } from "../ui/policies.ts";
import { mobilePath } from "../application/mobileRoutes.ts";
import { useState } from "react";
import type { CreationDraft } from "@kk-studio/creation-contracts";
import { router } from "expo-router";
import { Keyboard, ScrollView, View } from "react-native";
import { useApplication } from "../application/AppProvider.tsx";
import { Action, Card, Field, Icon, Label, Row } from "../ui/primitives.tsx";
import { Sheet } from "../ui/Sheet.tsx";
import { spacing } from "../ui/geometry.ts";
import { useAction } from "../ui/useAction.ts";
import { isTwelveAiConnection } from "../services/twelveAiProtocol.ts";
import {
  twelveAiVideoModels,
  videoModelProfile,
} from "../services/twelveAiVideoModels.ts";

export function ModelPicker({
  open,
  onClose,
  draft,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  draft: CreationDraft;
  onSelect: (id: string, model: string) => void;
}) {
  const { state, app } = useApplication();
  const { busy, run } = useAction();
  const [search, setSearch] = useState("");
  const [manual, setManual] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<string>();
  const [probing, setProbing] = useState<string>();
  const [failed, setFailed] = useState<Record<string, boolean>>({});

  const connections = mobileProviderConnections(state.snapshot?.connections);
  const connection =
    connections.find(
      (item) => item.id === (selected ?? draft.providerConnectionId),
    ) ?? connections[0];
  const id = connection?.id;
  const probe = id ? state.health[id] : undefined;
  const readFailed = id ? failed[id] : false;
  const isLoading = id != null && probing === id;
  const video = draft.kind === "video";
  const builtIn =
    video && connection && isTwelveAiConnection(connection)
      ? twelveAiVideoModels
      : [];
  const known = Array.from(
    new Set([...builtIn, ...(probe?.models.map((model) => model.id) ?? [])]),
  ).filter((model) => !video || Boolean(videoModelProfile(model)));
  const query = search.trim().toLowerCase();
  const models = known.filter((model) => model.toLowerCase().includes(query));

  function close() {
    Keyboard.dismiss();
    setSearch("");
    setManual("");
    setShowManual(false);
    setExpanded(false);
    setSelected(undefined);
    onClose();
  }

  function select(connectionId: string, model: string) {
    onSelect(connectionId, model);
    close();
  }

  function discover(connectionId: string) {
    void run(async () => {
      setProbing(connectionId);
      setFailed((current) => ({ ...current, [connectionId]: false }));
      try {
        await app.probeConnection(connectionId);
      } catch {
        setFailed((current) => ({ ...current, [connectionId]: true }));
      } finally {
        setProbing(undefined);
      }
    });
  }

  return (
    <Sheet
      title="选择模型"
      open={open}
      onClose={close}
      size={expanded ? "full" : "medium"}
      onExpand={expanded ? undefined : () => setExpanded(true)}
      controls={
        connection ? (
          <View
            style={{
              paddingHorizontal: spacing.page,
              gap: spacing.controls,
              paddingBottom: spacing.content,
            }}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0 }}
            >
              {connections.map((item) => (
                <Action
                  key={item.id}
                  compact
                  selected={item.id === id}
                  label={item.name}
                  onPress={() => setSelected(item.id)}
                />
              ))}
            </ScrollView>
            <View>
              <Field
                label="搜索模型"
                hideLabel
                placeholder="搜索模型…"
                value={search}
                onChangeText={setSearch}
                onFocus={() => {
                  setShowManual(false);
                  setExpanded(true);
                }}
                autoCapitalize="none"
                style={{
                  height: 48,
                  paddingVertical: 0,
                  paddingLeft: 38,
                  borderRadius: 24,
                  paddingRight: search ? 52 : 14,
                }}
              />
              <View
                pointerEvents="none"
                style={{ position: "absolute", left: spacing.content, top: 14 }}
              >
                <Icon name="search" size={20} />
              </View>
              {search !== "" && (
                <Action
                  compact
                  quiet
                  iconOnly
                  icon="close"
                  label="清除搜索"
                  onPress={() => setSearch("")}
                  style={{ position: "absolute", right: 0, top: 0 }}
                />
              )}
            </View>
          </View>
        ) : (
          <View />
        )
      }
      footer={
        <Row>
          <Action
            compact
            quiet
            label="管理连接"
            onPress={() => {
              close();
              router.push(mobilePath("connections"));
            }}
          />
          {connection && (
            <Action
              compact
              quiet
              label={showManual ? "返回模型列表" : "手动填写模型 ID"}
              onPress={() => {
                setShowManual(!showManual);
                setExpanded(true);
              }}
            />
          )}
        </Row>
      }
    >
      {!connection ? (
        <Label muted>还没有模型连接。</Label>
      ) : showManual ? (
        <>
          <Field
            label="手动填写模型 ID"
            value={manual}
            onChangeText={setManual}
            autoCapitalize="none"
          />
          <Action
            label="使用填写的模型"
            disabled={!manual.trim()}
            onPress={() => select(connection.id, manual.trim())}
          />
        </>
      ) : (
        <>
          {readFailed ? (
            <Card>
              <Row>
                <View style={{ flex: 1, gap: 4 }}>
                  <Label danger>读取模型失败</Label>
                  <Label small muted>
                    暂时无法读取当前连接的模型目录。
                  </Label>
                </View>
                <Action
                  compact
                  primary
                  label="重试"
                  disabled={busy}
                  onPress={() => discover(connection.id)}
                />
              </Row>
            </Card>
          ) : (
            <Row>
              <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
                <Label small muted>
                  {isLoading
                    ? "正在读取模型目录…"
                    : query
                      ? models.length
                        ? `${models.length} 个匹配模型`
                        : "没有匹配的模型"
                      : probe || known.length
                        ? "可用模型"
                        : "尚未读取此连接的模型目录"}
                </Label>
              </View>
              <Action
                compact
                quiet
                label={probe ? "刷新目录" : "发现模型"}
                busy={isLoading}
                disabled={busy && !isLoading}
                onPress={() => discover(connection.id)}
              />
            </Row>
          )}
          {readFailed && models.length > 0 && (
            <Label small muted>
              上次加载的模型
            </Label>
          )}
          {probe && !readFailed && (
            <Label small muted>
              连接可达 · 生成未验证
            </Label>
          )}
          {builtIn.length > 0 && (
            <Label small muted>
              文本生视频 · 固定单条；Grok 需要首帧，当前不支持。
            </Label>
          )}
          {models.map((model) => (
            <Action
              key={model}
              menu
              icon={draft.kind === "image" ? "image" : "sparkles"}
              label={model}
              detail={videoModelProfile(model)?.description ?? connection.name}
              selected={
                connection.id === draft.providerConnectionId &&
                model === draft.model
              }
              onPress={() => select(connection.id, model)}
            />
          ))}
        </>
      )}
    </Sheet>
  );
}
