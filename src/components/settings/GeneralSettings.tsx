import { isTauri } from "@tauri-apps/api/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import UiIcon from "../UiIcon";
import {
  DEFAULT_HISTORY_LIMIT,
  type SettingsPreferences,
} from "../../domain/settings";
import GeneralAppearance from "./GeneralAppearance";
import {
  appChannel,
  appChannelLabel,
  appPlatform,
  appVersion,
  releasedAppVersion,
} from "../../runtime/appInfo";
import { SettingRow, SettingsToggle } from "./SettingsControls";
import AppUpdateSettings from "./AppUpdateSettings";
import GeneralAdvancedPreferences from "./GeneralAdvancedPreferences";
import SettingsStepper from "./SettingsStepper";
import GeneralSystemSettings from "./GeneralSystemSettings";
import SettingsScopeBar from "./SettingsScopeBar";
import type { SettingsSection } from "./SettingsSectionData";

type GeneralSubgroup = "creation" | "system";

function resolveGeneralTitle(
  short: boolean,
  group: GeneralSubgroup | null,
): string {
  if (!short || !group) return "通用设置";
  return group === "creation" ? "创作偏好" : "桌面与系统";
}

function resolveGeneralPencilNode(
  short: boolean,
  group: GeneralSubgroup | null,
): string {
  if (!short) return "kKk2I";
  if (group === "creation") return "N9CXVH";
  if (group === "system") return isTauri() ? "w1M1W" : "RbCQt";
  return "IqadT";
}

function ShortGroupLinks({
  hidden,
  onSelect,
}: {
  hidden: boolean;
  onSelect: (key: GeneralSubgroup, button: HTMLButtonElement) => void;
}) {
  const systemSummary = isTauri()
    ? "关闭窗口行为、开机启动、防止休眠"
    : "使用说明、版本状态与偏好重置";
  return (
    <div hidden={hidden} className="general-group-links">
      {(["creation", "system"] as const).map((key) => {
        const label = key === "creation" ? "创作偏好" : "桌面与系统";
        return (
          <button
            key={key}
            type="button"
            className="package-setting-row"
            aria-label={label}
            onClick={(event) => onSelect(key, event.currentTarget)}
          >
            <span>
              <strong>{label}</strong>
              <small>
                {key === "creation"
                  ? "浮岛布局、撤销历史、生成水印"
                  : systemSummary}
              </small>
            </span>
            <UiIcon name="chevron-right" size={16} />
          </button>
        );
      })}
    </div>
  );
}

interface GeneralSettingsProps {
  preferences: SettingsPreferences;
  onChange: (patch: Partial<SettingsPreferences>, message?: string) => void;
  onReset: () => void;
  onNavigate?: (section: SettingsSection) => void;
  generalDetail?: "updates" | "advanced";
  compactWeb?: boolean;
}

export default function GeneralSettings({
  preferences,
  onChange,
  onReset,
  onNavigate,
  generalDetail,
  compactWeb = false,
}: GeneralSettingsProps) {
  const [short, setShort] = useState(
    () => window.matchMedia("(max-height: 640px)").matches,
  );
  const [group, setGroup] = useState<GeneralSubgroup | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const returnTo = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const media = window.matchMedia("(max-height: 640px)");
    function resize() {
      setShort(media.matches);
      if (!media.matches) setGroup(null);
    }
    resize();
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);

  useLayoutEffect(() => {
    if (short && group) heading.current?.focus();
    else if (returnTo.current) {
      if (short) returnTo.current.focus();
      returnTo.current = null;
    }
  }, [short, group]);

  if (generalDetail === "updates") {
    return <AppUpdateSettings />;
  }

  const showOverview = !short || !group;
  const showSystem = !short || group === "system";
  const scopeBar = showOverview && (
    <SettingsScopeBar section="general" onNavigate={onNavigate} />
  );

  return (
    <>
      {short && group && (
        <button
          type="button"
          className="settings-action secondary"
          onClick={() => setGroup(null)}
        >
          返回通用设置
        </button>
      )}
      <h2
        className="settings-page-title"
        id="settings-section-title"
        ref={heading}
        tabIndex={-1}
      >
        {resolveGeneralTitle(short, group)}
      </h2>
      {showOverview && (
        <>
          <p className="settings-page-intro">
            {short
              ? "常用选项直接修改，其他偏好按组进入。"
              : compactWeb
                ? "修改后自动保存并立即生效；保存失败时保留当前选择，方便重试。"
                : "偏好修改后立即生效；保存失败时保留选项并提供重试。"}
          </p>
          {!compactWeb && scopeBar}
        </>
      )}
      <div
        className="settings-general-rows"
        data-pencil-node={resolveGeneralPencilNode(short, group)}
      >
        {showOverview && (
          <GeneralAppearance
            preferences={preferences}
            onChange={onChange}
            compactWeb={compactWeb}
          />
        )}
        {short && (
          <ShortGroupLinks
            hidden={group !== null}
            onSelect={(key, button) => {
              returnTo.current = button;
              setGroup(key);
            }}
          />
        )}
        <section
          hidden={short && group !== "creation"}
          className="settings-general-section"
          data-pencil-node="kKk2I"
          aria-labelledby="settings-creation-title"
        >
          <h3
            hidden={short}
            id="settings-creation-title"
            className="settings-general-heading"
          >
            创作偏好
          </h3>
          <SettingRow
            id="floating"
            title="浮岛布局"
            description={
              compactWeb
                ? "根据可用空间调整工作区的浮动卡片布局。"
                : "工作区改为浮动卡片"
            }
          >
            <SettingsToggle
              id="floating"
              checked={preferences.floatingLayout}
              onChange={(floatingLayout) => onChange({ floatingLayout })}
            />
          </SettingRow>
          <SettingRow
            id="historyLimit"
            title="撤销历史"
            description={`5–100 步，默认 ${DEFAULT_HISTORY_LIMIT} 步。`}
          >
            <SettingsStepper
              id="historyLimit"
              value={preferences.historyLimit}
              min={5}
              max={100}
              step={5}
              labelledBy="historyLimit-label"
              describedBy="historyLimit-description"
              onChange={(historyLimit) => onChange({ historyLimit })}
            />
          </SettingRow>
          <SettingRow
            id="watermark"
            title="生成内容水印"
            description="服务商协议暂未开放水印开关。"
            className="settings-watermark-row"
          >
            <SettingsToggle
              id="watermark"
              checked={false}
              disabledReason="服务商协议暂未开放水印开关"
            />
          </SettingRow>
        </section>
        {showSystem && (
          <GeneralSystemSettings
            short={short}
            preferences={preferences}
            onChange={onChange}
          />
        )}
        <div
          hidden={!showSystem}
          className="settings-general-version"
          data-pencil-node="pQjSj"
        >
          <div>
            <span className="settings-general-version-title">版本状态</span>
            <div className="settings-general-version-description">
              当前运行版本 v{appVersion}（{appChannelLabel}
              {appChannel === "dev" && releasedAppVersion
                ? ` · 线上正式版 v${releasedAppVersion}`
                : ""}
              ）· {appPlatform()}
              。检查更新请前往「软件更新」。
            </div>
          </div>
          <span className="settings-general-version-ready kk-pill-box">
            已就绪
          </span>
        </div>
        {short && !group && (
          <p className="settings-section-intro">
            偏好修改后立即生效；失败时保留选项并可重试。
          </p>
        )}
      </div>
      {compactWeb && scopeBar}
      {(showSystem || generalDetail === "advanced") && (
        <GeneralAdvancedPreferences
          open={generalDetail === "advanced"}
          onReset={onReset}
        />
      )}
    </>
  );
}
