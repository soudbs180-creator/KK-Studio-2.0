import type { LocalStorePreset } from "../../domain/localModelStore";
import SettingsExternalLink from "./SettingsExternalLink";

const sourceLabels: Record<LocalStorePreset["sourceKind"], string> = {
  official: "官方精选",
  community: "社区精选",
  "external-runtime": "外部引擎",
};

const modalityLabels: Record<LocalStorePreset["modality"], string> = {
  text: "文本",
  "vision-language": "图文理解",
  image: "图片",
  video: "视频",
  audio: "音频",
};

export const formatLocalStoreBytes = (value: number | null | undefined) =>
  value == null ? "按需连接" : `${(value / 1024 ** 3).toFixed(1)} GiB`;

export default function LocalModelStoreCard({
  preset,
  installed,
  downloading,
  busy,
  onInstall,
}: {
  preset: LocalStorePreset;
  installed: boolean;
  downloading: boolean;
  busy: boolean;
  onInstall: (preset: LocalStorePreset) => void;
}) {
  return (
    <li
      className="settings-model-candidate local-store-card"
      data-installed={installed}
    >
      <div className="local-store-card-main">
        <div className="local-store-card-info">
          <div className="local-store-card-title">
            <strong>{preset.name}</strong>
            <span className="local-store-badge">
              {modalityLabels[preset.modality]} ·{" "}
              {sourceLabels[preset.sourceKind]}
            </span>
          </div>
          <p>{preset.notes}</p>
          <small>
            体积：{formatLocalStoreBytes(preset.declaredBytes)} ·{" "}
            {installed
              ? "已安装就绪"
              : preset.installable
                ? "支持下载校验"
                : "外部连接 / 待固定摘要"}
            {" · "}
            <SettingsExternalLink href={preset.sourceUrl}>
              模型来源
            </SettingsExternalLink>
          </small>
        </div>
        <button
          type="button"
          className="settings-action secondary local-store-install-btn"
          disabled={busy || !preset.installable}
          title={preset.installable ? "选择目录后下载并校验" : preset.notes}
          onClick={() => onInstall(preset)}
        >
          {downloading
            ? "下载中…"
            : installed
              ? "重新安装"
              : preset.installable
                ? "一键下载"
                : "需外部连接"}
        </button>
      </div>
    </li>
  );
}
