import { useEffect, useState } from "react";
import { SettingRow } from "./SettingsControls";
import { isFeatureEntryEnabled } from "../../app/featureFlags.ts";
import {
  getLocalAccountProvider,
  LOCAL_ACCOUNT_CHANGED_EVENT,
  type AccountProfile,
} from "../../features/account/index.ts";

export default function ProfileUsagePage() {
  const account = getLocalAccountProvider();
  const [profile, setProfile] = useState<AccountProfile>(() =>
    account.getProfile(),
  );
  const [draftName, setDraftName] = useState(profile.displayName);
  const [draftBio, setDraftBio] = useState(profile.bio);
  const [savedHint, setSavedHint] = useState<string | null>(null);
  const showCloud = isFeatureEntryEnabled("settings/account/cloud");

  useEffect(() => {
    const refreshProfile = () => {
      const next = getLocalAccountProvider().getProfile();
      setProfile(next);
      setDraftName(next.displayName);
      setDraftBio(next.bio);
    };
    window.addEventListener(LOCAL_ACCOUNT_CHANGED_EVENT, refreshProfile);
    return () =>
      window.removeEventListener(LOCAL_ACCOUNT_CHANGED_EVENT, refreshProfile);
  }, []);
  const dirty =
    draftName.trim() !== profile.displayName || draftBio.trim() !== profile.bio;

  function saveProfile(): void {
    const next = getLocalAccountProvider().updateProfile({
      displayName: draftName,
      bio: draftBio,
    });
    setProfile(next);
    setDraftName(next.displayName);
    setDraftBio(next.bio);
    setSavedHint("已保存到本机");
  }

  return (
    <div
      className="pen-settings-page"
      data-pencil-node="n6gXFS"
      data-pencil-variant="u5epHk"
    >
      <h2 className="settings-page-title" id="settings-section-title">
        个人资料
      </h2>
      <p className="settings-section-intro settings-page-description">
        管理个人信息，无需登录也可使用本地创作。
      </p>
      <section className="pen-settings-group">
        <h3>账户</h3>
        <SettingRow
          id="profile-login"
          title="登录状态"
          description="当前设备尚未连接云端账户。"
        >
          <span>未登录</span>
        </SettingRow>
        <SettingRow
          id="profile-mode"
          title="创作模式"
          description="项目与个人资料保存在本机。"
        >
          <span>本地模式</span>
        </SettingRow>
      </section>
      <section className="pen-settings-group">
        <h3>个人资料</h3>
        <details className="storage-location">
          <summary className="package-setting-row">
            <span>
              <strong>昵称</strong>
              <small>{profile.displayName}</small>
            </span>
            <span className="settings-action secondary">编辑资料</span>
          </summary>
          <div className="settings-detail-stack">
            <label className="settings-field">
              显示名
              <input
                value={draftName}
                maxLength={40}
                onChange={(event) => {
                  setDraftName(event.target.value);
                  setSavedHint(null);
                }}
              />
            </label>
            <label className="settings-field">
              简介（可选）
              <input
                value={draftBio}
                maxLength={280}
                placeholder="写一句本机备注"
                onChange={(event) => {
                  setDraftBio(event.target.value);
                  setSavedHint(null);
                }}
              />
            </label>
            <div className="settings-action-group">
              <button
                type="button"
                className="settings-action secondary"
                disabled={!dirty}
                onClick={saveProfile}
              >
                保存到本机
              </button>
              {savedHint && (
                <span role="status" className="settings-section-intro">
                  {savedHint}
                </span>
              )}
            </div>
          </div>
        </details>
        {showCloud && (
          <button
            type="button"
            className="settings-action secondary"
            style={{ height: "var(--kk-control-h-md)" }}
            onClick={() =>
              alert("云端协作将于后续版本开放；当前请继续使用本地登录。")
            }
          >
            连接云端账号
          </button>
        )}
      </section>
    </div>
  );
}
