import { mobilePath } from "../../application/mobileRoutes.ts";
import { mobileProviderConnections } from "../../ui/policies.ts";
import { router } from "expo-router";
import { settingsGeometry } from "../../ui/geometry.ts";
import { useApplication } from "../../application/AppProvider.tsx";
import { Action, Card, Label } from "../../ui/primitives.tsx";
export function AccessSettings({
  section,
}: {
  section: "network" | "memory" | "models" | "extensions";
}) {
  const { state } = useApplication();
  return (
    <>
      {section === "network" && (
        <Card quiet>
          <Label title style={{ lineHeight: settingsGeometry.titleLineHeight }}>
            网络
          </Label>
          <Label muted>
            正式服务连接使用无凭据 URL 的
            HTTPS。凭据留在设备凭据库，查询参数和重定向不能承载 Key。
          </Label>
          <Action
            label="服务连接地址与访问检查"
            onPress={() => router.push(mobilePath("connections"))}
          />
          <Action
            label="自定义代理 / 证书"
            disabled
            reason="手机端尚无可保存并核验的代理或自定义证书适配器，现有连接使用设备网络。"
          />
        </Card>
      )}
      {section === "memory" && (
        <Card quiet>
          <Label title style={{ lineHeight: settingsGeometry.titleLineHeight }}>
            记忆
          </Label>
          <Action
            label="开启手机记忆"
            disabled
            reason="尚无手机端记忆存储与检索适配器；不会把桌面共享文件视为已同步。"
          />
        </Card>
      )}
      {section === "models" && (
        <Card quiet>
          <Label title style={{ lineHeight: settingsGeometry.titleLineHeight }}>
            模型访问
          </Label>
          <Label muted>
            {mobileProviderConnections(state.snapshot?.connections).length}{" "}
            个设备连接。模型发现表示可达，不证明生成或计费已完成。
          </Label>
          <Action
            label="模型与端点能力"
            onPress={() => router.push(mobilePath("connections"))}
          />
          <Action
            label="提示词 / 模板 / 角色库"
            onPress={() => router.push(mobilePath("library"))}
          />
        </Card>
      )}
      {section === "extensions" && (
        <Card quiet>
          <Label title style={{ lineHeight: settingsGeometry.titleLineHeight }}>
            扩展
          </Label>
          <Label muted>
            本地有限工具与提案可用。角色、Skill 指令、MCP 工具和远程 Agent
            权限分别管理。
          </Label>
          <Action
            label="扩展、执行来源与批准"
            onPress={() => router.push(mobilePath("skills"))}
          />
        </Card>
      )}
    </>
  );
}
