import { useEffect, useState, useSyncExternalStore } from "react";
import type { ProviderConnection } from "../../domain/providerConnections.ts";
import {
  agentConnection,
  isAgentQuotaExhausted,
} from "../../features/agent/index.ts";
import {
  readProviderBilling,
  type ProviderBilling,
} from "../../integrations/providers/providerBilling.ts";
import { Badge, Button } from "../ui";

const percent = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });
const number = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 4 });
const resetTime = new Intl.DateTimeFormat("zh-CN", {
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function CodexUsageReadings() {
  const { status, usage, usageError } = useSyncExternalStore(
    agentConnection.subscribe,
    agentConnection.getState,
  );
  const [loading, setLoading] = useState(false);
  const windows = usage.filter(({ id }) => id.startsWith("codex:"));
  async function refresh() {
    setLoading(true);
    try {
      await agentConnection.refreshUsage();
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="provider-readings">
      {!usageError && isAgentQuotaExhausted(windows) && (
        <Badge variant="warning">额度耗尽</Badge>
      )}
      {windows.map(({ id, label, minutes, remaining, resetsAt }) => {
        const used = 100 - remaining;
        const period =
          minutes === 300 ? "5 小时" : minutes === 10080 ? "7 天" : label;
        const resets = resetsAt ? new Date(resetsAt * 1000) : undefined;
        return (
          <div className="provider-quota-window" key={id}>
            <span>{period}</span>
            <progress
              aria-label={`${period}已用额度`}
              value={used}
              max={100}
              data-tone={
                remaining === 0
                  ? "danger"
                  : remaining <= 20
                    ? "warning"
                    : "success"
              }
            />
            <strong>已用 {percent.format(used)}%</strong>
            <span>剩余 {percent.format(remaining)}%</span>
            {resets && Number.isFinite(resets.getTime()) && (
              <time dateTime={resets.toISOString()}>
                {resetTime.format(resets)} 重置
              </time>
            )}
          </div>
        );
      })}
      {!windows.length && (
        <small>
          {status === "connected"
            ? usageError || "额度待读取"
            : "连接主 Agent 后可查看当前账号额度"}
        </small>
      )}
      {windows.length > 0 && usageError && (
        <small role="status">{usageError}</small>
      )}
      {status === "connected" && (
        <Button
          variant="ghost"
          heightTier="32px"
          disabled={loading}
          onClick={() => void refresh()}
        >
          {loading ? "正在读取额度" : "刷新额度"}
        </Button>
      )}
    </div>
  );
}

function formatAmount(amount: number, unit?: string) {
  if (unit && /^[A-Z]{3}$/.test(unit)) {
    return new Intl.NumberFormat("zh-CN", {
      style: "currency",
      currency: unit,
      maximumFractionDigits: 4,
    }).format(amount);
  }
  return [number.format(amount), unit].filter(Boolean).join(" ");
}

export function ApiBillingReadings({
  connection,
}: {
  connection: ProviderConnection;
}) {
  const [billing, setBilling] = useState<ProviderBilling>();
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    void readProviderBilling(connection)
      .then(
        (result) => {
          if (current) setBilling(result);
        },
        () => {
          if (current) setBilling({ state: "unavailable" });
        },
      )
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [connection, revision]);
  function refresh() {
    setLoading(true);
    setRevision((value) => value + 1);
  }
  return (
    <div className="provider-readings provider-billing-readings">
      <div className="provider-billing-metrics" role="status">
        {billing?.state === "ready" ? (
          <>
            {billing.valid === false && (
              <Badge variant="danger">密钥已失效</Badge>
            )}
            {billing.multiplier !== undefined && (
              <span>
                倍率 <strong>{number.format(billing.multiplier)}×</strong>
              </span>
            )}
            {billing.balance !== undefined && (
              <span>
                余额{" "}
                <strong>{formatAmount(billing.balance, billing.unit)}</strong>
              </span>
            )}
            {billing.used !== undefined && (
              <span>
                已用 <strong>{formatAmount(billing.used, billing.unit)}</strong>
              </span>
            )}
            {billing.remaining !== undefined && (
              <span>
                剩余额度{" "}
                <strong>
                  {formatAmount(billing.remaining, billing.unit)}
                  {billing.limit !== undefined &&
                    ` / ${formatAmount(billing.limit, billing.unit)}`}
                </strong>
              </span>
            )}
            {billing.balance === undefined &&
              billing.remaining === undefined && (
                <small>供应商未返回余额或剩余额度</small>
              )}
          </>
        ) : (
          <small>
            {billing?.state === "credential"
              ? "请先配置 API Key"
              : billing?.state === "unavailable"
                ? "暂时无法读取计费数据"
                : billing?.state === "unsupported"
                  ? "供应商未提供可识别的计费数据"
                  : "余额与倍率待读取"}
          </small>
        )}
      </div>
      <Button
        variant="ghost"
        heightTier="32px"
        disabled={loading}
        onClick={refresh}
      >
        {loading ? "正在读取" : billing ? "刷新余额与倍率" : "查询余额与倍率"}
      </Button>
    </div>
  );
}
