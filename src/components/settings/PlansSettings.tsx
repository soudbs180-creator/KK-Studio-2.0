import { useEffect, useState } from "react";
import { SettingRow } from "./SettingsControls";
import { LocalUsageDashboard } from "./LocalUsageDashboard";
import UsageSettings from "./UsageSettings";
import type { CreationProject } from "../../features/creation/index.ts";
import type { SaveState } from "../../features/creation/index.ts";
import { isFeatureEntryEnabled } from "../../app/featureFlags.ts";
import {
  getLocalAccountProvider,
  LOCAL_ACCOUNT_CHANGED_EVENT,
  type LocalUsageBudget,
} from "../../features/account/index.ts";
import { getDailySummaries, getUsageKpis } from "../../features/usage/index.ts";

export default function PlansSettings({
  projects,
  saveState,
}: {
  projects: readonly CreationProject[];
  saveState: SaveState;
}) {
  const [days, setDays] = useState(7);
  const showCloudCredits = isFeatureEntryEnabled("settings/usage/cloud");
  const [budget, setBudget] = useState<LocalUsageBudget>(() =>
    getLocalAccountProvider({
      readTokensUsed: () => getUsageKpis().totalTokens,
    }).getUsageBudget(),
  );
  const [draftBudget, setDraftBudget] = useState(
    budget.tokenBudget === null ? "" : String(budget.tokenBudget),
  );

  useEffect(() => {
    const refresh = () => {
      const next = getLocalAccountProvider({
        readTokensUsed: () => getUsageKpis().totalTokens,
      }).getUsageBudget();
      setBudget(next);
      setDraftBudget(next.tokenBudget === null ? "" : String(next.tokenBudget));
    };
    refresh();
    window.addEventListener(LOCAL_ACCOUNT_CHANGED_EVENT, refresh);
    window.addEventListener("kk:token-usage-changed", refresh);
    return () => {
      window.removeEventListener(LOCAL_ACCOUNT_CHANGED_EVENT, refresh);
      window.removeEventListener("kk:token-usage-changed", refresh);
    };
  }, []);

  function saveBudget(): void {
    const trimmed = draftBudget.trim();
    const value =
      trimmed === ""
        ? null
        : Number.isFinite(Number(trimmed))
          ? Number(trimmed)
          : null;
    const next = getLocalAccountProvider({
      readTokensUsed: () => getUsageKpis().totalTokens,
    }).setTokenBudget(value);
    setBudget(next);
    setDraftBudget(next.tokenBudget === null ? "" : String(next.tokenBudget));
  }

  function exportDailyUsage() {
    const rows = getDailySummaries(days).map((row) =>
      [
        row.date,
        row.requests,
        row.promptTokens,
        row.completionTokens,
        row.totalTokens,
      ].join(","),
    );
    const text = ["日期,请求数,输入 Token,输出 Token,总 Token", ...rows].join(
      "\r\n",
    );
    const link = document.createElement("a");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", text], { type: "text/csv;charset=utf-8" }),
    );
    link.href = url;
    link.download = `KK-Design-用量-${days}天.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div
      className="pen-settings-groups"
      data-pencil-node="e2Zfw"
      data-pencil-variant="QFcIr"
    >
      <section className="pen-settings-group">
        <h3>账户计费</h3>
        <SettingRow
          id="usage-plan"
          title="套餐与积分"
          description="当前设备仅记录本机用量。"
        >
          <span>本地模式</span>
        </SettingRow>
        {showCloudCredits && <p>平台积分服务尚未接入。</p>}
      </section>
      <section className="pen-settings-group">
        <h3>本机统计</h3>
        <details className="storage-location">
          <summary className="package-setting-row">
            <span>
              <strong>任务记录</strong>
              <small>仅统计当前设备已有记录。</small>
            </span>
            <span className="settings-action secondary">查看记录</span>
          </summary>
          <div className="settings-detail-stack">
            <UsageSettings projects={projects} saveState={saveState} />
            <details className="settings-usage-guide">
              <summary>Token 用量明细</summary>
              <LocalUsageDashboard />
            </details>
            <h3 className="settings-detail-label">本机用量与预算</h3>
            <div className="settings-detail-card">
              <div>
                <span>已用 Token（本机）</span>
                <strong>{budget.tokensUsed.toLocaleString()}</strong>
              </div>
              <div>
                <span>预算提示</span>
                <strong>{budget.budgetLabel}</strong>
              </div>
            </div>
            <label className="settings-field">
              本机 Token 预算（留空表示不限制）
              <input
                inputMode="numeric"
                value={draftBudget}
                placeholder="例如 100000"
                onChange={(event) => setDraftBudget(event.target.value)}
              />
            </label>
            <div className="settings-action-group">
              <button
                type="button"
                className="settings-action secondary"
                onClick={saveBudget}
              >
                保存本机预算
              </button>
            </div>
          </div>
        </details>
        <SettingRow
          id="usage-export"
          title="导出统计"
          description="按所选时间范围导出每日 Token 用量。"
        >
          <div className="usage-export-actions">
            <select
              aria-label="导出时间范围"
              value={days}
              onChange={(event) => setDays(Number(event.target.value))}
            >
              <option value="7">近 7 天</option>
              <option value="14">近 14 天</option>
            </select>
            <button
              type="button"
              className="settings-action secondary"
              onClick={exportDailyUsage}
            >
              导出 CSV
            </button>
          </div>
        </SettingRow>
      </section>
    </div>
  );
}
