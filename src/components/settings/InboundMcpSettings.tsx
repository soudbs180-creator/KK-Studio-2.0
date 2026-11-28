import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import { agentConnection } from "../../features/agent/index.ts";
import {
  INBOUND_MCP_TARGETS,
  INBOUND_MCP_TOKEN_ENV,
} from "../../features/mcp/index.ts";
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
  | {
      action: "set";
      targetId: string;
      enabled: boolean;
      url: string;
      paired?: true;
    };
type Pairing = {
  token: string;
  expiresAt: number;
  url: string;
  revision: number;
};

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
  const connection = useSyncExternalStore(
    agentConnection.subscribe,
    agentConnection.getState,
  );
  const [pairing, setPairing] = useState<Pairing>();
  const [showToken, setShowToken] = useState(false);
  const [state, setState] = useState<State>();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const active = useRef(false);
  const errorNotice = useRef<HTMLParagraphElement>(null);
  const reportBusy = useSettingsNavigationBusy();
  const connected = desktop && connection.status === "connected";
  const grant =
    connected && pairing?.revision === connection.connectionRevision
      ? pairing
      : undefined;

  useEffect(() => {
    setPairing(undefined);
    setShowToken(false);
  }, [connected, connection.connectionRevision]);

  useEffect(() => {
    if (!grant) return;
    const timeout = setTimeout(
      () => {
        setPairing(undefined);
        setShowToken(false);
      },
      Math.max(0, grant.expiresAt - Date.now()),
    );
    return () => clearTimeout(timeout);
  }, [grant]);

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

  async function run(request: Request | "pick" | "pair" | "revoke") {
    if (!desktop || active.current) return;
    active.current = true;
    setBusy(true);
    reportBusy(true);
    setError("");
    setMessage("");
    try {
      if (request === "pair" || request === "revoke") {
        const reply = await agentConnection.pairInboundMcp(request === "pair");
        setShowToken(false);
        if (reply.pairing) {
          setPairing({
            ...reply.pairing,
            url: reply.url,
            revision: connection.connectionRevision,
          });
          setUrl(reply.url);
          setMessage("临时只读授权已创建，有效期 10 分钟。");
        } else {
          setPairing(undefined);
          setMessage("已撤销临时授权。");
        }
      } else if (request === "pick") {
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
      data-pencil-node="C3d5GZ"
    >
      <h3 className="settings-detail-label" id="inbound-mcp-title">
        入站 MCP
      </h3>
      <p className="settings-network-activity">
        让外部客户端使用本机 MCP 服务。客户端连接需在其界面测试。
      </p>
      {!desktop && <p role="status">{unavailable}</p>}
      {desktop && (
        <SettingRow
          id="inbound-mcp-pairing"
          title="临时只读授权"
          description="连接本机 Agent 后，授权外部客户端读取当前工作区，10 分钟后失效。"
        >
          <button
            type="button"
            className="settings-action secondary"
            disabled={!connected || busy}
            onClick={() => void run(grant ? "revoke" : "pair")}
          >
            {grant ? "撤销临时授权" : "创建临时授权"}
          </button>
        </SettingRow>
      )}
      {grant && (
        <label className="settings-field">
          <span>在外部客户端进程中设置 {INBOUND_MCP_TOKEN_ENV}</span>
          <input
            type="text"
            autoComplete="off"
            spellCheck={false}
            readOnly
            value={showToken ? grant.token : "••••••••"}
          />
        </label>
      )}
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
        {connected && (
          <button
            type="button"
            className="settings-action secondary"
            disabled={busy}
            onClick={() => {
              if (grant) setShowToken(!showToken);
              else void run("revoke");
            }}
          >
            {grant
              ? showToken
                ? "隐藏临时授权"
                : "显示临时授权"
              : "撤销临时授权"}
          </button>
        )}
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
                  void run({
                    action: "set",
                    targetId: target.id,
                    enabled,
                    url,
                    ...(enabled &&
                    target.client === "codex-cli" &&
                    grant?.url === url
                      ? { paired: true }
                      : {}),
                  })
                }
              />
              {grant &&
                !busy &&
                status === "on" &&
                target.client === "codex-cli" && (
                  <button
                    type="button"
                    className="settings-action secondary"
                    onClick={() =>
                      void run({
                        action: "set",
                        targetId: target.id,
                        enabled: true,
                        url: grant.url,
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
      {busy && <p role="status">正在处理入站 MCP…</p>}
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
