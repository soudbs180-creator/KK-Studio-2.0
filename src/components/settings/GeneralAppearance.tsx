import {
  ACCENT_PRESETS,
  type SettingsPreferences,
} from "../../domain/settings";
import { InlineSelect } from "../ui";
import { SettingRow } from "./SettingsControls";

export default function GeneralAppearance({
  preferences,
  onChange,
  compactWeb = false,
}: {
  preferences: SettingsPreferences;
  onChange: (patch: Partial<SettingsPreferences>) => void;
  compactWeb?: boolean;
}) {
  return (
    <section
      className="settings-general-section settings-appearance"
      data-pencil-node="kKk2I"
      aria-labelledby="settings-appearance-title"
    >
      <h3 id="settings-appearance-title" className="settings-general-heading">
        外观与语言
      </h3>
      <SettingRow
        id="language"
        title="界面语言"
        description={
          compactWeb
            ? "只改变界面语言，不修改你的创作内容。"
            : "当前提供简体中文界面。"
        }
      >
        <InlineSelect
          labelledBy="language-label"
          value="zh-CN"
          disabled
          title="当前默认提供简体中文界面"
          options={[{ value: "zh-CN", label: "简体中文" }]}
        />
      </SettingRow>

      <SettingRow
        id="theme"
        title="主题外观"
        description={
          compactWeb
            ? "可跟随设备，或固定使用深色、浅色。"
            : "跟随设备切换深色或浅色。"
        }
      >
        <div
          className="settings-theme-options"
          role="radiogroup"
          aria-labelledby="theme-label"
        >
          {(["system", "dark", "light"] as const).map((theme) => (
            <label key={theme}>
              <input
                type="radio"
                name="settings-theme"
                value={theme}
                checked={preferences.theme === theme}
                onChange={() => onChange({ theme })}
              />
              {{ system: "跟随系统", dark: "深色", light: "浅色" }[theme]}
            </label>
          ))}
        </div>
      </SettingRow>

      <SettingRow
        id="accent"
        title="强调色"
        description={
          compactWeb
            ? "用于重要提示与焦点，不改变素材本身的颜色。"
            : "仅用于明确标注的重要内容。"
        }
      >
        <InlineSelect
          labelledBy="accent-label"
          value={preferences.accent}
          options={ACCENT_PRESETS.map(({ id, label }) => ({
            value: id,
            label: compactWeb && id === "default" ? "品牌绿" : label,
          }))}
          onChange={(accent) => onChange({ accent })}
        />
      </SettingRow>
    </section>
  );
}
