import {
  ACCENT_PRESETS,
  type SettingsPreferences,
} from "../../domain/settings";
import { InlineSelect } from "../ui";
import { SettingRow } from "./SettingsControls";

export default function GeneralAppearance({
  preferences,
  onChange,
}: {
  preferences: SettingsPreferences;
  onChange: (patch: Partial<SettingsPreferences>) => void;
}) {
  return (
    <section
      className="settings-general-section settings-appearance"
      data-figma-node="4457:63562"
      aria-labelledby="settings-appearance-title"
    >
      <h3 id="settings-appearance-title" className="settings-general-heading">
        外观与语言
      </h3>
      <SettingRow
        id="language"
        title="界面语言"
        description="当前提供简体中文界面。"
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
        description="跟随设备切换深色或浅色。"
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
        description="仅用于明确标注的重要内容。"
      >
        <InlineSelect
          labelledBy="accent-label"
          value={preferences.accent}
          options={ACCENT_PRESETS.map(({ id, label }) => ({
            value: id,
            label,
          }))}
          onChange={(accent) => onChange({ accent })}
        />
      </SettingRow>
    </section>
  );
}
