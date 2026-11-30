import { PhoneHeader, PhoneLink } from "../ui/PhoneChrome.tsx";
import { mobilePath } from "../application/mobileRoutes.ts";
import { router, useLocalSearchParams } from "expo-router";
import { useApplication } from "../application/AppProvider.tsx";
import { MOBILE_AGENT_UNAVAILABLE_REASON } from "../services/agentClient.ts";
import { SkillTemplateCatalog } from "./SkillTemplateCatalog.tsx";
import {
  Action,
  Card,
  Content,
  Header,
  Label,
  Screen,
} from "../ui/primitives.tsx";
export default function ExtensionsScreen() {
  const { state } = useApplication(),
    project = state.snapshot?.projects.find(
      (p) => p.id === state.snapshot?.activeProjectId,
    );
  const { section } = useLocalSearchParams<{ section?: string }>();
  if (section === "templates") return <SkillTemplateCatalog />;
  const sections = [
    ["skills", "技能", "管理本地指令"],
    ["plugins", "插件与本地工具", "工具权限与批准"],
    ["mcp", "MCP 连接", "管理工具服务"],
    ["source", "执行模式", "来源与限制"],
    ["records", "执行记录", "查看任务、结果与操作"],
    ["roles", "协作角色", "管理角色与职责"],
  ] as const;
  const selected = sections.find(([id]) => id === section);
  if (!selected)
    return (
      <Screen>
        <PhoneHeader title="扩展与工具" back />
        <Content>
          <Card style={{ padding: 0, gap: 0 }}>
            {sections.map(([id, title, detail]) => (
              <PhoneLink
                key={id}
                title={title}
                detail={detail}
                onPress={() =>
                  id === "records"
                    ? router.push(mobilePath("tasks"))
                    : router.push({
                        pathname: mobilePath("skills"),
                        params: { section: id },
                      })
                }
              />
            ))}
          </Card>
        </Content>
      </Screen>
    );
  return (
    <Screen>
      <Header title={selected[1]} back />
      <Content>
        {section === "source" && (
          <Card>
            <Label title>执行来源</Label>
            <Label>默认主 Agent：Codex</Label>
            <Label muted>
              手机创作使用你明确选择的模型连接。本地工具由 KK
              在设备内执行有限操作，角色和指令不会增加工具权限。
            </Label>
            <Action
              label="启动 Codex Agent"
              disabled
              reason={MOBILE_AGENT_UNAVAILABLE_REASON}
            />
            <Action
              label="管理创作模型连接"
              onPress={() => router.push(mobilePath("connections"))}
            />
          </Card>
        )}
        {section === "plugins" && (
          <Card>
            <Label title>本地工具与批准</Label>
            <Label muted>
              {project
                ? `${project.name} · ${project.canvas.nodes.length} 个节点 · ${project.canvas.edges.length} 条连接`
                : "先选择或创建一个设备项目。"}
            </Label>
            <Label>
              管理当前项目的协作角色、扩展能力与生成提案。操作先预览并暂存，批准后生效。
            </Label>
            <Action
              primary
              label="查看提案 / 批准 / 拒绝 / 撤回"
              disabled={!project}
              onPress={() =>
                router.push(mobilePath("project-proposals", project!.id))
              }
            />
            <Action
              label="管理项目"
              onPress={() => router.push(mobilePath("projects"))}
            />
          </Card>
        )}
        {section === "roles" && (
          <Card>
            <Label title>角色与协作职责</Label>
            <Label muted>
              角色说明是创作库中的文字。应用前预览目标草稿，只改变输入，不创建执行账号或启动其他
              Agent。
            </Label>
            <Action
              label="角色说明与提示词库"
              onPress={() => router.push(mobilePath("library"))}
            />
            <Action
              label="多 Agent 远程协作"
              disabled
              reason="手机端尚无绑定账号、设备与项目权限的协作执行协议。"
            />
          </Card>
        )}
        {section === "skills" && (
          <Card>
            <Label title>技能与模板</Label>
            <Action primary label="浏览模板"
              onPress={() => router.push({ pathname: mobilePath("skills"), params: { section: "templates" } })} />
            <Action
              label="管理已保存的技能"
              onPress={() => router.push(mobilePath("library"))}
            />
          </Card>
        )}
        {section === "mcp" && (
          <Card>
            <Label title>MCP 工具</Label>
            <Action
              label="连接或运行 MCP 工具"
              disabled
              reason="尚未配置经过手机账号、设备和项目授权的工具端点；桌面本地 MCP 进程不能自动在手机执行。"
            />
            <Label muted small>
              模型选择、身份登录或导入角色说明均不会授予工具执行权限。
            </Label>
          </Card>
        )}
      </Content>
    </Screen>
  );
}
