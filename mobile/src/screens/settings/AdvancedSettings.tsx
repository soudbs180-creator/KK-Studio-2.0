import { mobilePath } from "../../application/mobileRoutes.ts";
import { useState } from "react";
import { settingsGeometry } from "../../ui/geometry.ts";
import { router } from "expo-router";
import Constants from "expo-constants";
import mobileApp from "../../../app.json";
import { Platform } from "react-native";
import { useApplication } from "../../application/AppProvider.tsx";
import { Action, Card, Label } from "../../ui/primitives.tsx";
export function AdvancedSettings({
  section,
}: {
  section: "security" | "updates";
}) {
  const { app, state } = useApplication(),
    [diagnostics, setDiagnostics] = useState(false);
  const project = state.snapshot?.projects.find(
    (p) => p.id === state.snapshot?.activeProjectId,
  );
  return (
    <>
      {section === "security" && (
        <Card quiet>
          <Label title style={{ lineHeight: settingsGeometry.titleLineHeight }}>
            高级
          </Label>
          <Action
            label="本地提案与批准"
            disabled={!project}
            onPress={() =>
              router.push(mobilePath("project-proposals", project!.id))
            }
          />
          <Action
            label="批量素材 / 原件与衍生作品"
            onPress={() => router.push(mobilePath("assets"))}
          />
          <Action
            label="全局搜索"
            onPress={() => router.push(mobilePath("search"))}
          />
          <Action
            label={diagnostics ? "收起设备诊断" : "查看设备诊断"}
            onPress={() => setDiagnostics(!diagnostics)}
          />
          {diagnostics && (
            <Label muted small>
              设备标识：{state.deviceId}
              {"\n"}
              {app.deps.allowLoopbackHttp
                ? "开发构建允许本机回环 HTTP 测试；外网 HTTP 仍禁用。"
                : "正式连接仅允许 HTTPS。"}
            </Label>
          )}
        </Card>
      )}
      {section === "updates" && (
        <Card quiet>
          <Label title style={{ lineHeight: settingsGeometry.titleLineHeight }}>
            更新
          </Label>
          <Label>
            KK Design {Platform.OS === "web" ? "手机网页版" : "手机客户端"} ·
            当前版本{" "}
            {Platform.OS === "web"
              ? mobileApp.expo.version
              : (Constants.expoConfig?.version ?? "未报告")}
          </Label>
          <Action
            label="检查应用更新"
            disabled
            reason="当前构建尚未配置更新通道与签名发布，不能报告可安装的新版本。"
          />
          <Label muted small>
            独立手机运行时。原件写入并校验完成后，任务才会显示已保存；未验证的云同步、计费与远程执行能力会明确标示。
          </Label>
        </Card>
      )}
    </>
  );
}
