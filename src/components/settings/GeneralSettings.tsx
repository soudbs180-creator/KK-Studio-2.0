import { isTauri } from "@tauri-apps/api/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import UiIcon from "../UiIcon";
import {
  DEFAULT_HISTORY_LIMIT,
  type SettingsPreferences,
} from "../../domain/settings";
import GeneralAppearance from "./GeneralAppearance";
import { appPlatform, appVersion } from "../../runtime/appInfo";
import { SettingRow, SettingsToggle } from "./SettingsControls";
import AppUpdateSettings from "./AppUpdateSettings";
import GeneralAdvancedPreferences from "./GeneralAdvancedPreferences";
import SettingsStepper from "./SettingsStepper";

import GeneralSystemSettings from "./GeneralSystemSettings";

interface GeneralSettingsProps {
  preferences: SettingsPreferences;
  onChange: (patch: Partial<SettingsPreferences>, message?: string) => void;
  onReset: () => void;
  generalDetail?: "updates" | "advanced";
}

export default function GeneralSettings({
  preferences,
  onChange,
  onReset,
  generalDetail,
}: GeneralSettingsProps) {
  const [short, setShort] = useState(
    () => window.matchMedia("(max-height: 640px)").matches,
  );
  const [group, setGroup] = useState<"creation" | "system" | null>(null);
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
        {short && group
          ? group === "creation"
            ? "创作偏好"
            : "桌面与系统"
          : "通用设置"}
      </h2>
      {(!short || !group) && (
        <p className="settings-page-intro">
          {short
            ? "常用选项直接修改，其他偏好按组进入。"
            : "偏好修改后立即生效；保存失败时保留选项并提供重试。"}
        </p>
      )}
      <div
        className="settings-general-rows"
        data-pencil-node={
          short
            ? group === "creation"
              ? "N9CXVH"
              : group === "system"
                ? isTauri()
                  ? "w1M1W"
                  : "RbCQt"
                : "IqadT"
            : "kKk2I"
        }
      >
        {(!short || !group) && (
          <GeneralAppearance preferences={preferences} onChange={onChange} />
        )}
        {short && (
          <div hidden={group !== null} className="general-group-links">
            {(["creation", "system"] as const).map((key) => (
              <button
                key={key}
                type="button"
                className="package-setting-row"
                aria-label={key === "creation" ? "创作偏好" : "桌面与系统"}
                onClick={(event) => {
                  returnTo.current = event.currentTarget;
                  setGroup(key);
                }}
              >
                <span>
                  <strong>
                    {key === "creation" ? "创作偏好" : "桌面与系统"}
                  </strong>
                  <small>
                    {key === "creation"
                      ? "浮岛布局、撤销历史、生成水印"
                      : isTauri()
                        ? "关闭窗口行为、开机启动、防止休眠"
                        : "使用说明、版本状态与偏好重置"}
                  </small>
                </span>
                <UiIcon name="chevron-right" size={16} />
              </button>
            ))}
          </div>
        )}
        <section
          hidden={short && group !== "creation"}
          className="settings-general-section"
          data-figma-node="4457:63564"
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
            description="工作区改为浮动卡片"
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
        {(!short || group === "system") && (
          <GeneralSystemSettings
            short={short}
            preferences={preferences}
            onChange={onChange}
          />
        )}

        <div
          hidden={short && group !== "system"}
          className="settings-general-version"
          data-figma-node="655:142688"
        >
          <div>
            <span className="settings-general-version-title">版本状态</span>
            <div className="settings-general-version-description">
              当前运行版本 v{appVersion} · {appPlatform()}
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

      {(!short || group === "system" || generalDetail === "advanced") && (
        <GeneralAdvancedPreferences
          open={generalDetail === "advanced"}
          onReset={onReset}
        />
      )}
    </>
  );
}
