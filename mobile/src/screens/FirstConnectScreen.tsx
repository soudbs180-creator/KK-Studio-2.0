import { mobilePath } from "../application/mobileRoutes.ts";
import { useMemo, useState } from "react";
import { Platform, View } from "react-native";
import { router } from "expo-router";
import { useApplication } from "../application/AppProvider.tsx";
import {
  Action,
  Card,
  Content,
  Field,
  Header,
  Label,
  Screen,
} from "../ui/primitives.tsx";
import { useAction } from "../ui/useAction.ts";

type ConnectPhase = "empty" | "ready" | "testing" | "failed" | "success";

function pencilProps(node: string) {
  // Expo Web maps testID → data-testid; keep a parallel data-pencil-node when possible.
  return {
    testID: node,
    ...(Platform.OS === "web"
      ? ({ "data-pencil-node": node } as Record<string, string>)
      : {}),
  };
}

export default function FirstConnectScreen() {
  const { app } = useApplication();
  const { busy, run } = useAction();
  const [url, setUrl] = useState("https://api.openai.com/v1");
  const [key, setKey] = useState("");
  const [phase, setPhase] = useState<ConnectPhase>("empty");
  const [message, setMessage] = useState("");
  const [savedId, setSavedId] = useState<string>();

  const ready = useMemo(
    () => url.trim().startsWith("http") && key.trim().length > 0,
    [url, key],
  );

  const visiblePhase: ConnectPhase =
    phase === "testing" || phase === "failed" || phase === "success"
      ? phase
      : ready
        ? "ready"
        : "empty";

  const statusText =
    visiblePhase === "testing"
      ? "正在测试连接…"
      : visiblePhase === "failed"
        ? message || "连接测试失败，请检查地址与密钥后重试。"
        : visiblePhase === "success"
          ? "连接可用。可以进入工作区。"
          : visiblePhase === "ready"
            ? "已填写必要信息，可以测试连接。"
            : "填写 API 地址和密钥后开始测试。";

  return (
    <View style={{ flex: 1 }} {...pencilProps("G2D65")}>
      <Screen keyboard>
        <Header title="首次连接 AI" back />
        <Content>
          <View
            {...pencilProps("dNYY9")}
            accessibilityLabel={`连接状态 ${visiblePhase}`}
          >
            <Label muted>{statusText}</Label>
          </View>
          <View {...pencilProps("yGl97")}>
            <Card>
              <Field
                label="HTTPS API 地址"
                value={url}
                onChangeText={(value) => {
                  setUrl(value);
                  if (phase === "failed" || phase === "success")
                    setPhase("empty");
                }}
                autoCapitalize="none"
                keyboardType="url"
              />
              <Field
                label="API Key"
                value={key}
                onChangeText={(value) => {
                  setKey(value);
                  if (phase === "failed" || phase === "success")
                    setPhase("empty");
                }}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="off"
              />
              <View {...pencilProps("F38cN")}>
                <Action
                  label="测试连接"
                  busy={busy || phase === "testing"}
                  disabled={!ready || phase === "testing" || phase === "success"}
                  onPress={() =>
                    void run(async () => {
                      setPhase("testing");
                      setMessage("");
                      let id = savedId;
                      try {
                        id = await app.saveConnection(
                          {
                            id,
                            name: "首次连接",
                            baseUrl: url.trim(),
                            protocol: "openai-compatible",
                            capabilities: {
                              text: true,
                              image: false,
                              maxOutputs: 1,
                            },
                          },
                          key,
                        );
                        setSavedId(id);
                        await app.probeConnection(id);
                        setPhase("success");
                        setMessage("");
                      } catch (error) {
                        setPhase("failed");
                        setMessage(
                          error instanceof Error
                            ? error.message
                            : "连接测试失败",
                        );
                        if (id) {
                          try {
                            await app.removeConnection(id);
                          } catch {
                            /* keep failure visible */
                          }
                          setSavedId(undefined);
                        }
                      }
                    })
                  }
                />
              </View>
            </Card>
          </View>
          <Action
            primary
            label={
              visiblePhase === "success"
                ? "使用并进入工作区"
                : "测试通过后可进入"
            }
            disabled={visiblePhase !== "success"}
            onPress={() => router.replace(mobilePath("landing"))}
          />
          <View {...pencilProps("CxzM1")}>
            <Action
              label="暂不连接，进入工作区"
              onPress={() => router.replace(mobilePath("landing"))}
            />
          </View>
        </Content>
      </Screen>
    </View>
  );
}
