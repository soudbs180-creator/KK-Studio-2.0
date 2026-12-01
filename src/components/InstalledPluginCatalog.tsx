import { useSyncExternalStore } from "react";
import { pluginStore } from "../features/plugins/index.ts";

export default function InstalledPluginCatalog({ query }: { query: string }) {
  const { plugins } = useSyncExternalStore(
    pluginStore.subscribe,
    pluginStore.getState,
  );
  const needle = query.trim().toLocaleLowerCase();
  const visible = plugins.filter((plugin) =>
    [plugin.name, plugin.description].some((value) =>
      value?.toLocaleLowerCase().includes(needle),
    ),
  );

  return (
    <section
      className="extension-plugin-library"
      aria-labelledby="my-plugins-title"
    >
      <h2 className="catalog-section-title" id="my-plugins-title">
        我的插件
      </h2>
      {visible.length ? (
        <div className="catalog-card-grid extension-plugin-grid">
          {visible.map((plugin) => (
            <article
              key={plugin.id}
              className="catalog-card extension-plugin-card"
            >
              <div className="catalog-card-body">
                <div className="connector-title-row">
                  <strong>{plugin.name}</strong>
                  <small>
                    {plugin.version} · {plugin.local ? "本地" : "远程"}
                  </small>
                </div>
                {plugin.description && <p>{plugin.description}</p>}
              </div>
              <span className="connector-status-tag">
                {plugin.enabled ? "已启用" : "已停用"}
              </span>
            </article>
          ))}
        </div>
      ) : (
        <p className="catalog-empty" role="status">
          {needle ? "没有匹配的已安装插件" : "暂无已安装插件"}
        </p>
      )}
    </section>
  );
}
