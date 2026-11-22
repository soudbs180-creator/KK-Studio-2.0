import { useEffect, useState } from "react";
import type {
  DailyUsageSummary,
  UsageKpis,
} from "../../features/usage/index.ts";
import {
  getDailySummaries,
  getModelBreakdown,
  getUsageKpis,
  getRecordedUsage,
} from "../../features/usage/index.ts";
import {
  ProfileModelBreakdownCard,
  ProfileRecentRecordsCard,
} from "./ProfileUsageCards";
import ProfileUsageChart from "./ProfileUsageCharts";

export function LocalUsageDashboard() {
  const [daysRange, setDaysRange] = useState<7 | 14>(7);
  const [hoveredDay, setHoveredDay] = useState<DailyUsageSummary | null>(null);
  const [kpis, setKpis] = useState<UsageKpis>(getUsageKpis);
  const [dailyData, setDailyData] = useState<DailyUsageSummary[]>(() =>
    getDailySummaries(7),
  );
  const [modelBreakdown, setModelBreakdown] =
    useState<Record<string, number>>(getModelBreakdown);
  useEffect(() => {
    const refreshUsage = () => {
      setKpis(getUsageKpis());
      setDailyData(getDailySummaries(daysRange));
      setModelBreakdown(getModelBreakdown());
    };
    refreshUsage();
    window.addEventListener("kk:token-usage-changed", refreshUsage);
    return () =>
      window.removeEventListener("kk:token-usage-changed", refreshUsage);
  }, [daysRange]);
  const modelEntries = Object.entries(modelBreakdown).sort(
    (a, b) => b[1] - a[1],
  );
  const totalModelTokens = modelEntries.reduce((sum, [, val]) => sum + val, 0);
  const recentRecords = getRecordedUsage().slice(-5).reverse();
  return (
    <>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: "10px",
        }}
      >
        {[
          {
            label: "累计消耗 Token",
            val: kpis.totalTokens.toLocaleString(),
            sub: `今日: ${kpis.todayTokens.toLocaleString()}`,
            color: "var(--kk-text-accent)",
          },
          {
            label: "输入 Prompt Tokens",
            val: kpis.promptTokens.toLocaleString(),
            sub: `占比 ${kpis.totalTokens ? Math.round((kpis.promptTokens / kpis.totalTokens) * 100) : 0}%`,
            color: "var(--kk-text-secondary)",
          },
          {
            label: "输出 Completion Tokens",
            val: kpis.completionTokens.toLocaleString(),
            sub: `占比 ${kpis.totalTokens ? Math.round((kpis.completionTokens / kpis.totalTokens) * 100) : 0}%`,
            color: "var(--kk-text-secondary)",
          },
          {
            label: "模型请求总频次",
            val: `${kpis.totalRequests.toLocaleString()} 次`,
            sub: "本机记录",
            color: "var(--kk-success)",
          },
        ].map((item) => (
          <div
            key={item.label}
            className="kk-card-box"
            style={{
              padding: "12px 14px",
              backgroundColor: "var(--kk-bg-card)",
              border: "1px solid var(--kk-border-subtle)",
            }}
          >
            <span
              style={{ fontSize: "12px", color: "var(--kk-text-secondary)" }}
            >
              {item.label}
            </span>
            <div
              style={{
                fontSize: "20px",
                fontWeight: 700,
                color: "var(--kk-text-primary)",
                marginTop: "4px",
              }}
            >
              {item.val}
            </div>
            <span
              style={{
                fontSize: "12px",
                color: item.color,
                marginTop: "2px",
                display: "block",
              }}
            >
              {item.sub}
            </span>
          </div>
        ))}
      </div>

      <ProfileUsageChart
        dailyData={dailyData}
        hoveredDay={hoveredDay}
        setHoveredDay={setHoveredDay}
        daysRange={daysRange}
        setDaysRange={setDaysRange}
      />

      <ProfileModelBreakdownCard
        modelEntries={modelEntries}
        totalModelTokens={totalModelTokens}
      />
      <ProfileRecentRecordsCard recentRecords={recentRecords} />
    </>
  );
}
