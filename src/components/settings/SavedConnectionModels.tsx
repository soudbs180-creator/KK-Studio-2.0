import { useState } from "react";
import type { ProviderConnection } from "../../domain/providerConnections";
import { catalogForConnection } from "../../features/models/index.ts";
import ProviderModelCatalog from "./ProviderModelCatalog";
import { savedConnectionProfile } from "./useScopedModelProviderDraft";

function ConnectionModels({ connection }: { connection: ProviderConnection }) {
  const [model, setModel] = useState(connection.model ?? "");
  if (
    connection.kind === "local_comfyui" ||
    connection.kind === "user_oauth_local" ||
    !connection.baseUrl
  ) {
    const models = catalogForConnection(connection);
    return models.length ? (
      <ul>
        {models.map((item) => (
          <li key={item.id}>{item.id}</li>
        ))}
      </ul>
    ) : (
      <p>当前连接没有已登记的模型。</p>
    );
  }
  return (
    <ProviderModelCatalog
      connection={connection}
      profile={{ ...savedConnectionProfile(connection), model }}
      onSelect={setModel}
      loading={false}
    />
  );
}

export default function SavedConnectionModels({
  connections,
  initialId,
  active,
}: {
  connections: readonly ProviderConnection[];
  initialId?: string;
  active: boolean;
}) {
  const [selected, setSelected] = useState(initialId);
  const connection =
    connections.find((item) => item.id === selected) ?? connections[0];
  return (
    <section className="settings-detail-stack">
      <h2
        className="settings-page-title"
        id={active ? "settings-section-title" : undefined}
      >
        模型管理
      </h2>
      <label className="settings-field">
        <span>连接</span>
        <select
          value={connection?.id ?? ""}
          onChange={(e) => setSelected(e.target.value)}
        >
          {connections.map((item) => (
            <option key={item.id} value={item.id}>
              {item.displayName}
            </option>
          ))}
        </select>
      </label>
      {connection && (
        <ConnectionModels key={connection.id} connection={connection} />
      )}
    </section>
  );
}
