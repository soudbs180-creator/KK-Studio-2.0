import { INBOUND_MCP_TARGETS } from "../../features/mcp/index.ts";
import { SettingRow, SettingsToggle } from "./SettingsControls.tsx";

const names = {
  "claude-code": "Claude Code",
  "codebuddy-enterprise": "CodeBuddy Enterprise",
  "codex-cli": "Codex CLI",
};
const unavailable = "请在带本机配置能力的桌面版管理入站 MCP。";
const statusText = {
  on: "条目已写入",
  off: "未启用",
  foreign: "已有外部同名配置",
  changed: "配置已在外部修改",
  error: "配置不可读取",
  unavailable: "请先选择项目目录",
};

export default function InboundMcpTargets({
  targets,
  desktop,
  busy,
  url,
  pairedUrl,
  onSet,
}: {
  targets?: { id: string; status: keyof typeof statusText }[];
  desktop: boolean;
  busy: boolean;
  url: string;
  pairedUrl?: string;
  onSet: (request: {
    targetId: string;
    enabled: boolean;
    url: string;
    paired?: true;
  }) => void;
}) {
  return (
    <div className="settings-detail-stack">
      {INBOUND_MCP_TARGETS.map((target) => {
        const status = targets?.find((entry) => entry.id === target.id)?.status;
        const scope = target.scope === "project" ? "项目级" : "用户级";
        const shared = target.relativePath === ".mcp.json";
        const id = "inbound-" + target.id;
        const description = status ? statusText[status] : "尚未读取";
        const disabledReason = !desktop
          ? unavailable
          : busy
            ? "配置操作进行中"
            : status !== "on" && status !== "off"
              ? description
              : undefined;
        return (
          <SettingRow
            key={id}
            id={id}
            title={names[target.client] + " · " + scope}
            description={
              shared
                ? description + " · 与另一客户端共用 .mcp.json"
                : description
            }
          >
            <SettingsToggle
              id={id}
              checked={status === "on"}
              disabledReason={disabledReason}
              onChange={(enabled) =>
                onSet({
                  targetId: target.id,
                  enabled,
                  url,
                  ...(enabled &&
                  target.client === "codex-cli" &&
                  pairedUrl === url
                    ? { paired: true }
                    : {}),
                })
              }
            />
            {pairedUrl &&
              !busy &&
              status === "on" &&
              target.client === "codex-cli" && (
                <button
                  type="button"
                  className="settings-action secondary"
                  onClick={() =>
                    onSet({
                      targetId: target.id,
                      enabled: true,
                      url: pairedUrl,
                      paired: true,
                    })
                  }
                >
                  应用临时配对配置
                </button>
              )}
          </SettingRow>
        );
      })}
    </div>
  );
}
