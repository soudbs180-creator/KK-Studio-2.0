import { isTauri } from "@tauri-apps/api/core";
import ProviderNetworkSettings from "./ProviderNetworkSettings";
import { useEffect, useRef, useState } from "react";
import { readCompanionConnection } from "../../features/local-service/index.ts";
import CompanionSettings from "./CompanionSettings";
import { SettingRow } from "./SettingsControls";
import {
  readNetworkTimeout,
  releaseEndpoint,
  saveNetworkTimeout,
  timeoutOptions,
} from "./releaseConnection";

export default function NetworkSettingsPage({
  active,
  onModels,
  onFeedback,
}: {
  active: boolean;
  onModels: () => void;
  onFeedback: (message: string) => void;
}) {
  const [initiallyPaired] = useState(
    () => !!readCompanionConnection()?.enabled,
  );
  const [companionMounted, setCompanionMounted] = useState(initiallyPaired);
  const [timeout, setTimeoutValue] = useState(readNetworkTimeout);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    [],
  );
  async function diagnose() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setResult("");
    setError("");
    setChecking(true);
    const timer = window.setTimeout(() => controller.abort(), timeout * 1000);
    const start = performance.now();
    try {
      const response = await fetch(releaseEndpoint, {
        method: "HEAD",
        signal: controller.signal,
        cache: "no-store",
        credentials: "omit",
      });
      if (request.current !== controller) return;
      if (response.ok)
        setResult(
          `发布服务可达 · HTTP ${response.status} · ${Math.round(performance.now() - start)} ms`,
        );
      else setError(`发布服务返回 HTTP ${response.status}，请稍后重试。`);
    } catch {
      if (request.current === controller)
        setError(
          controller.signal.aborted
            ? "诊断超时，可再次运行。"
            : "无法连接发布服务，请检查网络后重试。",
        );
    } finally {
      window.clearTimeout(timer);
      if (request.current === controller) {
        request.current = null;
        setChecking(false);
      }
    }
  }
  return (
    <div className="pen-settings-groups" data-pencil-node="v26Qv">
      <section className="pen-settings-group">
        <h3>连接方式</h3>
        <SettingRow
          id="network-mode"
          title={isTauri() ? "模型连接" : "代理模式"}
          description="模型按各自的连接地址访问。"
        >
          <button
            className="settings-action secondary"
            type="button"
            onClick={onModels}
          >
            配置连接
          </button>
        </SettingRow>
        <div className="settings-detail-stack">
          <ProviderNetworkSettings active={active} />
        </div>
        <SettingRow
          id="network-test"
          title="网络诊断"
          description="检测此设备到发布服务的 HTTPS 连接。"
        >
          <button
            className="settings-action secondary"
            type="button"
            disabled={checking}
            onClick={() => void diagnose()}
          >
            {checking ? "检测中…" : "运行诊断"}
          </button>
        </SettingRow>
        {result && <p role="status">{result}</p>}
        {error && <p role="alert">{error}</p>}
      </section>
      <section className="pen-settings-group">
        <h3>请求策略</h3>
        <SettingRow
          id="request-timeout"
          title="超时时间"
          description="用于网络诊断和版本检查。"
        >
          <select
            aria-labelledby="request-timeout-label"
            value={timeout}
            onChange={(event) => {
              const value = Number(event.target.value);
              try {
                saveNetworkTimeout(value);
                setTimeoutValue(value);
              } catch {
                onFeedback("未能保存超时时间。");
              }
            }}
          >
            {timeoutOptions.map((seconds) => (
              <option value={seconds} key={seconds}>
                {seconds} 秒
              </option>
            ))}
          </select>
        </SettingRow>
        <SettingRow
          id="network-retry"
          title="失败重试"
          description="诊断和版本检查失败后可再次运行。"
        >
          <span>手动重试</span>
        </SettingRow>
      </section>
      <details
        className="settings-disclosure"
        open={initiallyPaired}
        onToggle={(event) => {
          if (event.currentTarget.open) setCompanionMounted(true);
        }}
      >
        <summary>网页本机仓库连接</summary>
        {companionMounted && <CompanionSettings onFeedback={onFeedback} />}
      </details>
      <details className="settings-disclosure">
        <summary>本地转发代理</summary>
        <code>npm run proxy → http://127.0.0.1:23210</code>
      </details>
    </div>
  );
}
