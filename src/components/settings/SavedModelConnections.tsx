import { useState } from "react";
import {
  isProviderGenerationVerified,
  type ProviderConnection,
} from "../../domain/providerConnections";
import { providerChannel } from "../../domain/modelChannels";
import { Button } from "../ui";
import { getProbeMetric } from "../../features/models/index.ts";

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
  onAdd,
  onConfigure,
  onModels,
}: {
  connections: readonly ProviderConnection[];
  active: boolean;
  onAdd: () => void;
  onConfigure: (connection: ProviderConnection) => void;
  onModels: (id?: string) => void;
}) {
  const [expanded, setExpanded] = useState<string>();
  return (
    <section className="model-access-saved" data-pencil-node="xwfhh">
      <h2
        className="settings-page-title"
        id={active ? "settings-section-title" : undefined}
      >
        模型接入
      </h2>
      <p>管理创作时使用的模型与工具。</p>
      <div className="saved-connections-heading">
        <h3>已添加的连接</h3>
        <Button heightTier="40px" variant="primary" onClick={onAdd}>
          添加连接
        </Button>
      </div>
      <ul className="saved-connections-list">
        {connections.map((connection) => (
          <li
            key={connection.id}
            data-channel={
              connection.kind === "user_oauth_local" &&
              connection.channel !== "cli"
                ? "oauth"
                : providerChannel(connection)
            }
          >
            <div className="saved-connection-row">
              <div className="saved-connection-label">
                <strong title={connection.displayName}>
                  {connection.displayName}
                </strong>
                <small>{connectionStatus(connection)}</small>
              </div>
              <Button heightTier="40px" onClick={() => onConfigure(connection)}>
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
        ))}
      </ul>
      <small>在「配置」中管理连接，在「查看模型」中管理可用模型。</small>
      <div className="saved-connections-heading">
        <span>模型管理与默认选择</span>
        <Button heightTier="40px" onClick={() => onModels()}>
          查看模型
        </Button>
      </div>
    </section>
  );
}
