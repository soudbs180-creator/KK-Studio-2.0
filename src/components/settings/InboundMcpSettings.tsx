import { useEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import { INBOUND_MCP_TARGETS } from "../../features/mcp/index.ts";
import { SettingRow, SettingsToggle } from "./SettingsControls.tsx";
import { useSettingsNavigationBusy } from "./useSettingsBusy.ts";

const stateSchema = z.object({
  ok: z.literal(true),
  projectDir: z.string().nullable(),
  undoAvailable: z.boolean(),
  targets: z.array(
    z.object({
      id: z.string(),
      status: z.enum([
        "on",
        "off",
        "foreign",
        "changed",
        "error",
        "unavailable",
      ]),
    }),
  ),
});
const replySchema = z.discriminatedUnion("ok", [
  stateSchema,
  z.object({ ok: z.literal(false), error: z.string() }),
]);
type State = z.infer<typeof stateSchema>;
type Request =
  | { action: "inspect" | "undo" }
  | { action: "set"; targetId: string; enabled: boolean; url: string };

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

async function configure(request: Request) {
  const reply = replySchema.parse(
    await invoke("configure_inbound_mcp", { request }),
  );
  if (!reply.ok) throw Error(reply.error);
  return reply;
}

export default function InboundMcpSettings() {
  const desktop = isTauri();
  const [state, setState] = useState<State>();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const active = useRef(false);
  const errorNotice = useRef<HTMLParagraphElement>(null);
  const reportBusy = useSettingsNavigationBusy();

  useEffect(() => {
    let mounted = true;
    if (desktop)
      void configure({ action: "inspect" }).then(
        (reply) => {
          if (mounted) setState(reply);
        },
        (failure) => {
          if (mounted) setError(failureMessage(failure));
        },
      );
    return () => {
      mounted = false;
    };
  }, [desktop]);

  useEffect(() => {
    if (error && !busy)
      errorNotice.current?.scrollIntoView({ block: "nearest" });
  }, [error, busy]);

  async function run(request: Request | "pick") {
    if (!desktop || active.current) return;
    active.current = true;
    setBusy(true);
    reportBusy(true);
    setError("");
    setMessage("");
    try {
      if (request === "pick") {
        if (!(await invoke<boolean>("select_inbound_mcp_project"))) return;
        setState(await configure({ action: "inspect" }));
      } else {
        setState(await configure(request));
        if (request.action === "undo") setMessage("已撤销上一次配置。");
        if (request.action === "set") setMessage("已更新客户端配置。");
      }
    } catch (failure) {
      setError(failureMessage(failure));
      try {
        setState(await configure({ action: "inspect" }));
      } catch {
        setState(undefined);
      }
    } finally {
      reportBusy(false);
      setBusy(false);
      active.current = false;
    }
  }

  return (
    <section
      className="settings-detail-stack"
      aria-labelledby="inbound-mcp-title"
    >
      <h3 className="settings-detail-label" id="inbound-mcp-title">
        入站 MCP
      </h3>
      <p className="settings-network-activity">
        让外部客户端使用本机 MCP 服务。客户端连接需在其界面测试。
      </p>
      {!desktop && <p role="status">{unavailable}</p>}
      <label className="settings-field">
        <span>本机 MCP 服务地址</span>
        <input
          type="url"
          maxLength={512}
          disabled={!desktop || busy}
          placeholder="http://127.0.0.1:端口/mcp"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
        />
      </label>
      <div className="model-guide-actions">
        <button
          type="button"
          className="settings-action secondary"
          disabled={!desktop || busy}
          onClick={() => void run("pick")}
        >
          选择项目目录
        </button>
        <button
          type="button"
          className="settings-action secondary"
          disabled={!desktop || busy}
          onClick={() => void run({ action: "inspect" })}
        >
          刷新入站状态
        </button>
        <button
          type="button"
          className="settings-action secondary"
          disabled={busy || !state?.undoAvailable}
          onClick={() => void run({ action: "undo" })}
        >
          撤销上次配置
        </button>
      </div>
      {state?.projectDir && (
        <p className="settings-network-activity">
          项目目录：{state.projectDir}
        </p>
      )}
      <div className="settings-detail-stack">
        {INBOUND_MCP_TARGETS.map((target) => {
          const status = state?.targets.find(
            (entry) => entry.id === target.id,
          )?.status;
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
                  void run({ action: "set", targetId: target.id, enabled, url })
                }
              />
            </SettingRow>
          );
        })}
      </div>
      {busy && <p role="status">正在核对配置文件…</p>}
      {message && <p role="status">{message}</p>}
      {error && (
        <p role="alert" ref={errorNotice}>
          {error}
        </p>
      )}
    </section>
  );
}

function failureMessage(failure: unknown) {
  return typeof failure === "string"
    ? failure
    : failure instanceof Error && !(failure instanceof z.ZodError)
      ? failure.message
      : "无法读取本机配置状态，请刷新后核对。";
}
