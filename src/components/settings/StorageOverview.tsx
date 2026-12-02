import { useEffect, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { resourceDir } from "@tauri-apps/api/path";
import { usesNativeAssets } from "../../features/creation/index.ts";
import { readCompanionConnection } from "../../features/local-service/index.ts";
import type { CreationProject } from "../../features/creation/index.ts";
import type { SaveState } from "../../features/creation/index.ts";

export default function StorageOverview({
  projects,
  saveState,
  children,
}: {
  projects: readonly CreationProject[];
  saveState: SaveState;
  children: ReactNode;
}) {
  const [revision, refresh] = useState(0);
  const [info, setInfo] = useState({
    location: "读取中…",
    installation: "读取中…",
    native: false,
    usage: "未报告",
    quota: "未报告",
    error: "",
  });
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let active = true;
    setBusy(true);
    const companion = readCompanionConnection();
    const bytes = (value?: number) =>
      value !== undefined && Number.isFinite(value) && value >= 0
        ? `${(value / 1024 / 1024).toFixed(1)} MiB`
        : "未报告";
    void (async () => {
      if (usesNativeAssets()) {
        const location = await invoke<string>("get_storage_root");
        return {
          location,
          installation: await resourceDir().catch(() => "未能读取，请重试"),
          native: true,
          usage: "未报告",
          quota: "未报告",
          error: "",
        };
      }
      if (companion?.enabled)
        return {
          location: `本机伴随服务 · ${companion.endpoint}`,
          installation: "网页无需安装",
          native: false,
          usage: "未报告",
          quota: "未报告",
          error: "",
        };
      const estimate = await navigator.storage?.estimate?.();
      return {
        location: `当前浏览器 · ${location.origin}`,
        installation: "网页无需安装",
        native: false,
        usage: bytes(estimate?.usage),
        quota: bytes(estimate?.quota),
        error: "",
      };
    })()
      .then((result) => {
        if (active) setInfo(result);
      })
      .catch(() => {
        if (active)
          setInfo({
            location: "读取失败",
            installation: "未能读取",
            native: false,
            usage: "未报告",
            quota: "未报告",
            error: "保存位置未能读取，请重试；现有项目与原件保留。",
          });
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [revision]);
  const readable = saveState !== "loading" && saveState !== "read_error";
  const originals = new Set(
    projects.flatMap((project) =>
      project.items.flatMap((item) => (item.assetId ? [item.assetId] : [])),
    ),
  );
  return (
    <section
      className="pen-settings-groups"
      data-pencil-node="wbHh4"
      aria-label="数据保存与资源管理"
      aria-busy={busy}
    >
      <section className="pen-settings-group">
        <h3>本地数据</h3>
        <details className="storage-location">
          <summary>
            <span>保存位置</span>
            <span className="settings-action secondary">查看位置</span>
          </summary>
          <div className="settings-detail-card">
            <div>
              <span>客户端资源位置</span>
              <strong>{info.installation}</strong>
            </div>
            <div>
              <span>保存位置</span>
              <strong>{info.location}</strong>
            </div>
            <div>
              <span>项目保存位置</span>
              <strong>
                {info.native
                  ? `${info.location.replace(/[\\/]+$/, "")}/projects`
                  : info.location}
              </strong>
            </div>
            <div>
              <span>生成原件位置</span>
              <strong>
                {info.native
                  ? `${info.location.replace(/[\\/]+$/, "")}/assets`
                  : "与项目共用当前本地仓库"}
              </strong>
            </div>
          </div>
        </details>
        {children}
      </section>
      <section className="pen-settings-group">
        <h3>空间管理</h3>
        <details className="storage-location">
          <summary>
            <span>存储用量</span>
            <span className="settings-action secondary">查看用量</span>
          </summary>
          <div className="settings-detail-card">
            <div>
              <span>当前项目记录</span>
              <strong>{readable ? `${projects.length} 个` : "未读取"}</strong>
            </div>
            <div>
              <span>项目引用原件</span>
              <strong>{readable ? `${originals.size} 个` : "未读取"}</strong>
            </div>
            <div>
              <span>浏览器估算占用</span>
              <strong>{info.usage}</strong>
            </div>
            <div>
              <span>浏览器估算配额</span>
              <strong>{info.quota}</strong>
            </div>
          </div>
          <p className="settings-field-help">
            项目引用只统计已保存项目中的原件。浏览器用量由当前设备估算。
          </p>
        </details>
      </section>
      {info.error && <p role="alert">{info.error}</p>}
      <div className="settings-action-group">
        <button
          type="button"
          className="settings-action secondary"
          disabled={busy}
          onClick={() => refresh((value) => value + 1)}
        >
          {busy ? "读取中…" : "刷新存储信息"}
        </button>
      </div>
    </section>
  );
}
