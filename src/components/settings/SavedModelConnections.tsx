import { useState } from "react";
import {
  isProviderGenerationVerified,
  type ProviderConnection,
} from "../../domain/providerConnections";
import { providerChannel } from "../../domain/modelChannels";
import { Badge, Button } from "../ui";
import UiIcon from "../UiIcon";
import {
  ApiBillingReadings,
  CodexUsageReadings,
} from "./ProviderUsageReadings";
import { canReadProviderBilling } from "../../integrations/providers/providerBilling.ts";
import {
  catalogForConnection,
  getProbeMetric,
  readModelCatalogs,
} from "../../features/models/index.ts";

const CHANNEL_LABELS = {
  official: "官方 API",
  relay: "中转 API",
  oauth: "账号授权",
  cli: "CLI 直连",
  local: "本地模型",
} as const;

function connectionStatus(connection: ProviderConnection) {
  if (
    connection.kind === "user_oauth_local" &&
    connection.channel === "cli" &&
    connection.state === "disabled"
  )
    return "已添加 · 由 CLI 管理登录";
  if (connection.state === "disabled") return "已停用";
  if (connection.state === "quarantined") return "已隔离";
  if (connection.state === "degraded") return "连接不稳定";
  if (connection.state === "cooldown") return "冷却中";
  if (isProviderGenerationVerified(connection)) return "已验证生成";
  const probe = getProbeMetric(connection.id);
  if (probe) return probe.tier === "error" ? "检测失败" : "连通测试通过";
  return "配置已添加 · 尚未测试";
}

export default function SavedModelConnections({
  connections,
  active,
  showCodexUsage,
  onAdd,
  onConfigure,
  onModels,
}: {
  connections: readonly ProviderConnection[];
  active: boolean;
  showCodexUsage: boolean;
  onAdd: () => void;
  onConfigure: (connection: ProviderConnection) => void;
  onModels: (id?: string) => void;
}) {
  const [expanded, setExpanded] = useState<string>();
  const catalogs = readModelCatalogs();
  return (
    <section className="model-access-saved" data-pencil-node="xwfhh">
      <div className="saved-connections-heading">
        <h2
          className="settings-page-title"
          id={active ? "settings-section-title" : undefined}
        >
          连接与供应商
        </h2>
        <Button heightTier="40px" variant="primary" onClick={onAdd}>
          添加供应商
        </Button>
      </div>
      <div className="saved-connections-heading">
        <h3 id="saved-provider-list-title">
          供应商{" "}
          <span className="saved-provider-count">
            {connections.length + Number(showCodexUsage)}
          </span>
        </h3>
        <Button heightTier="40px" onClick={() => onModels()}>
          查看模型
        </Button>
      </div>
      <ul
        className="saved-connections-list"
        aria-labelledby="saved-provider-list-title"
      >
        {connections.map((connection) => {
          const channel =
            connection.kind === "user_oauth_local" &&
            connection.channel !== "cli"
              ? "oauth"
              : providerChannel(connection);
          const modelCount = catalogForConnection(connection, catalogs).length;
          const host = connection.baseUrl
            ? URL.parse(connection.baseUrl)?.hostname
            : undefined;
          return (
            <li key={connection.id} data-channel={channel}>
              <div className="saved-connection-row">
                <span className="provider-row-icon" aria-hidden="true">
                  <UiIcon
                    name={
                      channel === "oauth"
                        ? "user-round"
                        : channel === "local"
                          ? "hard-drive"
                          : channel === "cli"
                            ? "terminal"
                            : "key-round"
                    }
                    size={20}
                  />
                </span>
                <div className="saved-connection-label">
                  <div className="saved-connection-name">
                    <strong>{connection.displayName}</strong>
                    <Badge variant="neutral">{CHANNEL_LABELS[channel]}</Badge>
                  </div>
                  <small>
                    {host && `${host} · `}
                    {modelCount ? `${modelCount} 个模型` : "未登记模型"}
                  </small>
                  <small>{connectionStatus(connection)}</small>
                  {canReadProviderBilling(connection) && (
                    <ApiBillingReadings
                      key={JSON.stringify([
                        connection.baseUrl,
                        connection.credentialRef,
                      ])}
                      connection={connection}
                    />
                  )}
                  {channel === "oauth" && (
                    <small>此账号暂无可读取的额度数据</small>
                  )}
                </div>
                <Button
                  heightTier="40px"
                  onClick={() => onConfigure(connection)}
                >
                  配置
                </Button>
                <Button
                  heightTier="40px"
                  variant="ghost"
                  prefixIcon="ellipsis"
                  aria-label={`更多操作：${connection.displayName}`}
                  aria-expanded={expanded === connection.id}
                  onClick={() =>
                    setExpanded(
                      expanded === connection.id ? undefined : connection.id,
                    )
                  }
                />
              </div>
              {expanded === connection.id && (
                <div className="saved-connection-more">
                  <Button onClick={() => onModels(connection.id)}>
                    查看此连接的模型
                  </Button>
                </div>
              )}
            </li>
          );
        })}
        {showCodexUsage && (
          <li data-channel="codex-account">
            <div className="saved-connection-row">
              <span className="provider-row-icon" aria-hidden="true">
                <UiIcon name="user-round" size={20} />
              </span>
              <div className="saved-connection-label">
                <div className="saved-connection-name">
                  <strong>当前 Codex 账号</strong>
                  <Badge variant="neutral">登录账号</Badge>
                </div>
                <CodexUsageReadings />
              </div>
            </div>
          </li>
        )}
      </ul>
    </section>
  );
}
