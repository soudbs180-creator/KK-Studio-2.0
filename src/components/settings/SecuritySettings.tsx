import { isTauri } from "@tauri-apps/api/core";
import { SettingRow } from "./SettingsControls";
import type { SettingsSection } from "./SettingsSectionData";

export default function SecuritySettings({
  onNavigate,
}: {
  onNavigate: (section: SettingsSection) => void;
}) {
  return (
    <div
      className="pen-settings-groups"
      data-pencil-node="g22cg0"
      data-pencil-variant="ywzms"
    >
      <section className="pen-settings-group">
        <h3>隐私</h3>
        <SettingRow
          id="privacy-storage"
          title="本机数据"
          description="查看项目与原件的保存位置。"
        >
          <button
            type="button"
            className="settings-action secondary"
            onClick={() => onNavigate("storage")}
          >
            查看存储
          </button>
        </SettingRow>
        <SettingRow
          id="privacy-hardware"
          title="本机信息读取"
          description="只有你主动检测时才读取硬件信息。"
        >
          <span>按次检测</span>
        </SettingRow>
      </section>
      <section className="pen-settings-group">
        <h3>安全</h3>
        <SettingRow
          id="security-credentials"
          title="连接凭据"
          description={isTauri() ? "系统安全凭据库" : "当前浏览器会话"}
        >
          <button
            type="button"
            className="settings-action secondary"
            onClick={() => onNavigate("providers")}
          >
            管理连接
          </button>
        </SettingRow>
        <SettingRow
          id="security-extensions"
          title="扩展权限"
          description="查看已安装的扩展与授权配置。"
        >
          <button
            type="button"
            className="settings-action secondary"
            onClick={() => onNavigate("extensions")}
          >
            查看扩展
          </button>
        </SettingRow>
      </section>
    </div>
  );
}
