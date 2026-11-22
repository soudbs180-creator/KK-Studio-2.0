export default function OAuthAccessPanel({
  hidden = false,
}: {
  hidden?: boolean;
}) {
  return (
    <section
      className="model-access-config-panel model-access-unavailable"
      aria-label="OAuth 配置"
      id="model-access-panel-oauth"
      hidden={hidden}
    >
      <div className="model-access-config-heading">
        <div>
          <h3>授权状态</h3>
          <p>当前设备的账号授权桥接尚未接入。</p>
        </div>
        <span className="model-access-config-status">待接入</span>
      </div>
      <button
        type="button"
        className="settings-action secondary"
        disabled
        title="OAuth 授权桥接尚未接入"
      >
        开始授权
      </button>
    </section>
  );
}
