import { useEffect, useMemo, useRef, useState } from "react";
import {
  listLocalStorePresets,
  planPackageReplacement,
  type LocalStorePreset,
} from "../../domain/localModelStore";
import {
  localModelInstallation,
  runLocalModelInstallFlow,
} from "../../features/models";
import type {
  LocalInstallStatus,
  LocalInstallationSummary,
} from "../../domain/localModelInstallation";
import { confirmAction } from "../../runtime/confirmAction";
import { useSettingsNavigationBusy } from "./useSettingsBusy";
import LocalModelStoreCard, {
  formatLocalStoreBytes,
} from "./LocalModelStoreCard";

const MODALITY_FILTERS: ReadonlyArray<{
  id: "all" | LocalStorePreset["modality"];
  label: string;
}> = [
  { id: "all", label: "全部推荐" },
  { id: "vision-language", label: "图文理解" },
  { id: "video", label: "视频生成" },
  { id: "text", label: "文本推理" },
];

function backendFor(packageId: string): "cpu" | "cuda-13.4" | "none" {
  if (packageId.startsWith("minimax-h3")) return "none";
  return "cuda-13.4";
}

export default function LocalModelStorePanel() {
  const [filter, setFilter] = useState<"all" | LocalStorePreset["modality"]>(
    "all",
  );
  const presets = useMemo(
    () => listLocalStorePresets(filter === "all" ? undefined : filter),
    [filter],
  );
  const [installed, setInstalled] = useState<LocalInstallationSummary[]>([]);
  const [status, setStatus] = useState<LocalInstallStatus | null>(null);
  const [activePkgId, setActivePkgId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  const reportBusy = useSettingsNavigationBusy();

  useEffect(() => {
    mounted.current = true;
    void refreshInstalled();
    return () => {
      mounted.current = false;
    };
  }, []);

  async function refreshInstalled(): Promise<void> {
    try {
      const list = await localModelInstallation.listInstalled();
      if (mounted.current) setInstalled(list);
    } catch (cause) {
      if (!mounted.current) return;
      setInstalled([]);
      setError(
        cause instanceof Error
          ? cause.message
          : "无法读取已安装本地模型（网页版不可用）。",
      );
    }
  }

  async function installPreset(preset: LocalStorePreset): Promise<void> {
    if (!preset.installable || !preset.catalogRevision) {
      setMessage(preset.notes);
      return;
    }
    const existing = installed.find(
      (item) => item.packageId === preset.packageId,
    );
    if (existing) {
      const plan = planPackageReplacement({
        packageId: existing.packageId,
        installedRevision: "0".repeat(40),
        catalogRevision: preset.catalogRevision,
        installedBytes: preset.declaredBytes,
      });
      const deleteOld = await confirmAction(
        `将重新安装 ${preset.name}。是否在成功后删除旧文件以节省约 ${formatLocalStoreBytes(plan.bytesFreedIfDelete)} 空间？（以 Native receipt 为准）`,
      );
      if (!deleteOld) {
        const keep = await confirmAction("保留旧文件并继续安装新版本？");
        if (!keep) {
          setMessage("已取消更新。");
          return;
        }
      }
    }

    setBusy(true);
    setActivePkgId(preset.packageId);
    reportBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await runLocalModelInstallFlow(
        {
          packageIds: [preset.packageId],
          runtimeBackend: backendFor(preset.packageId),
        },
        {
          confirmDownload: async (plan) =>
            confirmAction(
              `将下载约 ${formatLocalStoreBytes(plan.downloadBytes)} 到 ${plan.destination}。确认开始安装？`,
            ),
          pollIntervalMs: 1000,
          maxPolls: 3600,
        },
      );
      if (mounted.current) {
        setStatus(result.status);
        setInstalled(result.installed);
      }
      if (result.status.state === "installed") {
        setMessage(`${preset.name} 已安装（验收仍为 unverified）。`);
      } else if (result.status.state === "cancelled") {
        setMessage("安装已取消；半包不会标为已安装。");
      } else {
        setError(result.status.error ?? "安装失败。");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "安装失败。");
    } finally {
      reportBusy(false);
      if (mounted.current) {
        setBusy(false);
        setActivePkgId(null);
      }
    }
  }

  async function cancelActive(): Promise<void> {
    if (!status) return;
    try {
      const next = await localModelInstallation.cancel(status.operationId);
      setStatus(next);
      setMessage("已请求取消安装。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "取消失败。");
    }
  }

  const progressPct =
    status && status.totalBytes && status.totalBytes > 0
      ? Math.min(
          100,
          Math.round(((status.completedBytes ?? 0) / status.totalBytes) * 100),
        )
      : 0;

  return (
    <section
      aria-label="本地模型商店"
      data-pencil-node="fLQih"
      className="settings-detail-stack local-model-store-panel"
      aria-busy={busy}
    >
      <div className="settings-section-heading">
        <div>
          <h3 className="settings-detail-label">可下载本地模型（推荐）</h3>
          <p className="settings-section-intro">
            一键选择目录下载精选本地权重，或连接已启动的 Ollama / ComfyUI
            引擎。首次启动绝不静默下载。
          </p>
        </div>
        <button
          type="button"
          className="settings-action secondary"
          disabled={busy}
          onClick={() => void refreshInstalled()}
        >
          刷新已安装
        </button>
      </div>

      <div
        className="local-store-filter-row"
        role="group"
        aria-label="按模型能力筛选"
      >
        {MODALITY_FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="local-store-filter-pill"
            aria-pressed={filter === item.id}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {status && (
        <div className="local-store-progress-card" role="status">
          <div className="local-store-progress-header">
            <span>
              安装进度：{status.state} ·{" "}
              {formatLocalStoreBytes(status.completedBytes)} /{" "}
              {formatLocalStoreBytes(status.totalBytes)} ({progressPct}%)
            </span>
            {busy && status.state !== "installed" && (
              <button
                type="button"
                className="settings-action secondary"
                onClick={() => void cancelActive()}
              >
                取消下载
              </button>
            )}
          </div>
          <div className="local-store-progress-track" aria-hidden="true">
            <div
              className="local-store-progress-fill"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {installed.length > 0 && (
        <ul className="settings-summary-list" aria-label="已安装本地模型">
          {installed.map((item) => (
            <li key={item.installationId}>
              {item.name} · {item.engine} · {item.backend}
              {item.associated ? " · 关联现有文件" : ""}
            </li>
          ))}
        </ul>
      )}

      <ul className="settings-model-candidates local-store-grid">
        {presets.map((preset) => (
          <LocalModelStoreCard
            key={preset.packageId}
            preset={preset}
            installed={installed.some(
              (item) => item.packageId === preset.packageId,
            )}
            downloading={busy && activePkgId === preset.packageId}
            busy={busy}
            onInstall={(target) => void installPreset(target)}
          />
        ))}
      </ul>
    </section>
  );
}
