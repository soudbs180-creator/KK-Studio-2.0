import { useLayoutEffect, useRef, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { restoreProviderConnection } from "../../features/creation/index.ts";
import { cliToolSchema, type CliTool } from "../../integrations/nativeCli";
import type { ProviderConnection } from "../../domain/providerConnections";
import { Button, Select } from "../ui";
import AgentConnectionSettings from "./AgentConnectionSettings";
import CodeBuddyConnectionSettings from "./CodeBuddyConnectionSettings";
import GoogleConnectionSettings from "./GoogleConnectionSettings";
import NativeCliControls from "./NativeCliControls";
import useNativeCliControls from "./useNativeCliControls";
import useSettingsBusy from "./useSettingsBusy";
import "./cli-connection-form.css";

const options = [
  { value: "codex", label: "Codex CLI" },
  { value: "gemini", label: "Gemini CLI" },
  { value: "codebuddy", label: "CodeBuddy CLI" },
] satisfies Array<{ value: CliTool; label: string }>;

function resolveCliStatus(
  info?: { complete?: boolean; installed?: boolean } | null,
): string {
  if (!info) return "尚未检测";
  if (info.complete) return "已安装";
  return info.installed ? "安装不完整" : "未安装";
}

function CliAuthGuideSection({
  active,
  expanded,
  tool,
  visited,
  state,
  onFeedback,
  setCodexBusy,
  setGeminiBusy,
  setBuddyBusy,
}: {
  active: boolean;
  expanded: boolean;
  tool: CliTool;
  visited: Partial<Record<CliTool, boolean>>;
  state: ReturnType<typeof useNativeCliControls>;
  onFeedback: (message: string) => void;
  setCodexBusy: (busy: boolean) => void;
  setGeminiBusy: (busy: boolean) => void;
  setBuddyBusy: (busy: boolean) => void;
}) {
  return (
    <div id="cli-guide" hidden={!expanded}>
      {visited.codex && (
        <div hidden={tool !== "codex"}>
          <AgentConnectionSettings
            onFeedback={onFeedback}
            onBusyChange={setCodexBusy}
          />
        </div>
      )}
      {visited.gemini && (
        <div hidden={tool !== "gemini"}>
          <GoogleConnectionSettings
            mode="cli"
            active={active && expanded && tool === "gemini"}
            onBusyChange={setGeminiBusy}
            onFeedback={onFeedback}
          />
        </div>
      )}
      {visited.codebuddy && (
        <div hidden={tool !== "codebuddy"}>
          <CodeBuddyConnectionSettings
            active={active && expanded && tool === "codebuddy"}
            onBusyChange={setBuddyBusy}
            onFeedback={onFeedback}
          />
        </div>
      )}
      {expanded && <NativeCliControls tool={tool} state={state} />}
    </div>
  );
}

export default function CliConnectionForm({
  active,
  connection,
  onClose,
  onBusyChange,
  onFeedback,
}: {
  active: boolean;
  connection?: ProviderConnection;
  onClose: () => void;
  onBusyChange: (value: boolean) => void;
  onFeedback: (message: string) => void;
}) {
  const initial = cliToolSchema.safeParse(connection?.provider);
  const [tool, setTool] = useState<CliTool>(
    initial.success ? initial.data : "codex",
  );
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const [nativeBusy, setNativeBusy] = useState(false);
  const [codexBusy, setCodexBusy] = useState(false);
  const [geminiBusy, setGeminiBusy] = useState(false);
  const [buddyBusy, setBuddyBusy] = useState(false);
  const [visited, setVisited] = useState<Partial<Record<CliTool, boolean>>>({});
  const state = useNativeCliControls(tool, active, setNativeBusy);
  const busy = [nativeBusy, saving, codexBusy, geminiBusy, buddyBusy].some(
    Boolean,
  );
  useSettingsBusy(active && busy, onBusyChange);
  const section = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const container = section.current?.closest("main.settings-content");
    if (active && container) container.scrollTop = 0;
  }, [active]);

  const installed = Boolean(state.info?.complete);
  const status = resolveCliStatus(state.info);
  const feedbackText =
    problem || state.loadingMessage || state.message || "尚未检查";

  async function add() {
    if (!installed || busy) return;
    setProblem("");
    setSaving(true);
    try {
      await restoreProviderConnection({
        id: connection?.id ?? "cli-" + tool,
        kind: "user_oauth_local",
        channel: "cli",
        provider: tool,
        displayName: state.label + " CLI",
        capabilities: {
          modalities: ["text"],
          operations: ["chat"],
          async: false,
        },
        state: state.bridge?.running ? "active" : "disabled",
        concurrencyLimit: 1,
        verificationStatus: "unverified",
      });
      onFeedback(state.label + " CLI 配置已保存");
      onClose();
    } catch (error) {
      setProblem(
        error instanceof Error ? error.message : "连接保存失败，请重试。",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      ref={section}
      className="cli-connection-form"
      data-pencil-node="bIgHz"
      aria-labelledby="cli-form-title"
    >
      <header>
        <h2 id="cli-form-title">连接 CLI 工具</h2>
        <p>仅电脑端：连接已安装并授权的 CLI。</p>
      </header>
      <div className="cli-tool-field">
        <label htmlFor="cli-form-tool">CLI 工具</label>
        <Select<CliTool>
          id="cli-form-tool"
          aria-label="CLI 工具"
          options={options}
          value={tool}
          selectHeight="40px"
          disabled={busy || Boolean(connection)}
          onChange={(next) => {
            setTool(next);
            setProblem("");
            setExpanded(false);
          }}
        />
      </div>
      <div className="cli-inspect-row">
        <span>{status}</span>
        {state.canCancelDetection ? (
          <Button heightTier="40px" onClick={state.cancelDetection}>
            取消等待检测
          </Button>
        ) : (
          <Button
            heightTier="40px"
            disabled={busy || !isTauri()}
            onClick={state.detect}
          >
            检查安装
          </Button>
        )}
      </div>
      <small>安装、授权与连通分别检查；未验证时不标为可用。</small>
      <div>
        <Button
          className="cli-guide-toggle"
          heightTier="40px"
          variant="ghost"
          suffixIcon={expanded ? "chevron-down" : "chevron-right"}
          aria-controls="cli-guide"
          aria-expanded={expanded}
          disabled={busy && expanded}
          onClick={() => {
            setVisited((previous) => ({ ...previous, [tool]: true }));
            setExpanded(!expanded);
          }}
        >
          路径与授权指引
        </Button>
        <CliAuthGuideSection
          active={active}
          expanded={expanded}
          tool={tool}
          visited={visited}
          state={state}
          onFeedback={onFeedback}
          setCodexBusy={setCodexBusy}
          setGeminiBusy={setGeminiBusy}
          setBuddyBusy={setBuddyBusy}
        />
      </div>
      <div className="cli-connection-feedback" role="status">
        <strong>{feedbackText}</strong>
        <small>
          {isTauri()
            ? "安装、登录与连通分别检查；仅在电脑端使用。"
            : "请在 KK Design 桌面版检查本机安装。网页可连接已启动的本机服务。"}
        </small>
      </div>
      <footer>
        <Button
          heightTier="40px"
          variant="ghost"
          disabled={busy}
          onClick={onClose}
        >
          取消
        </Button>
        <Button
          heightTier="40px"
          variant="primary"
          disabled={busy || !installed}
          onClick={add}
        >
          {connection ? "完成" : "添加连接"}
        </Button>
      </footer>
    </section>
  );
}
