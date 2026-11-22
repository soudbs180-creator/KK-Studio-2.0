import { isTauri } from "@tauri-apps/api/core";
import {
  DEFAULT_HISTORY_LIMIT,
  type SettingsPreferences,
} from "../../domain/settings";
import DesktopPreferences from "./DesktopPreferences";

export default function GeneralSystemSettings({
  short,
  preferences,
  onChange,
}: {
  short: boolean;
  preferences: SettingsPreferences;
  onChange: (patch: Partial<SettingsPreferences>) => void;
}) {
  return (
    <section
      className="settings-general-section"
      aria-labelledby="settings-system-title"
    >
      <h3
        hidden={short}
        id="settings-system-title"
        className="settings-general-heading"
      >
        桌面与系统
      </h3>

      {isTauri() ? (
        <DesktopPreferences preferences={preferences} onChange={onChange} />
      ) : (
        <p className="settings-section-intro">
          关闭窗口、开机启动和防止休眠由 Windows 桌面版管理。
        </p>
      )}

      <details className="settings-usage-guide" data-figma-node="214:715">
        <summary>
          <span>使用说明</span>
          <span className="settings-usage-guide-toggle">
            <span className="settings-usage-guide-expand">
              查看详细使用方法
            </span>
            <span className="settings-usage-guide-collapse">
              收起详细使用方法
            </span>
          </span>
        </summary>
        <p>
          可选择浅色、深色或跟随系统主题，并调整强调色与浮岛布局。画布历史步数支持
          5–100 步，默认 {DEFAULT_HISTORY_LIMIT}{" "}
          步。恢复默认偏好会保留项目、素材、模型连接与密钥。
        </p>
      </details>
    </section>
  );
}
