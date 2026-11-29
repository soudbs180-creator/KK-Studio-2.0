import type { RefObject } from "react";
import ModelProviderSettings from "./ModelProviderSettings";

export function FirstRunGuideShell({
  apiStep,
  apiVisited,
  headingRef,
  error,
  channelOptions,
  guideActions,
  setApiBusy,
  onOpenGoogle,
}: {
  apiStep: boolean;
  apiVisited: boolean;
  headingRef: RefObject<HTMLHeadingElement>;
  error: string;
  channelOptions: JSX.Element;
  guideActions: JSX.Element;
  setApiBusy: (busy: boolean) => void;
  onOpenGoogle: () => void;
}) {
  return (
    <div
      className="kk-modal-shell first-run-guide-shell"
      data-pencil-node={apiStep ? "j9vkPy" : "n90sL"}
    >
      <header className="first-run-guide-top" data-pencil-node="v8LfCz">
        <span className="first-run-brand">KK Design</span>
        <span>
          {apiStep ? "启动设置 / 连接 API 服务" : "启动设置 / 连接 AI（可选）"}
        </span>
      </header>
      <div className="first-run-guide-body">
        {!apiStep && (
          <div className="first-run-guide-content">
            <div className="first-run-heading-block" data-pencil-node="t3Vly">
              <h2 ref={headingRef} tabIndex={-1}>
                连接你的 AI
              </h2>
              <p>选择一种方式开始创作，也可以稍后在设置中添加。</p>
            </div>
            <div
              className="first-run-recommended-card"
              data-pencil-node="ZiddO"
            >
              <div
                className="first-run-recommended-info"
                data-pencil-node="GfMTT"
              >
                <strong>本机创作工作区与伴随服务已就绪</strong>
                <span>
                  草稿与资产实时落盘本机，随时可接入本地 ComfyUI、CLI
                  或云端模型路由。
                </span>
              </div>
              <span className="first-run-recommended-badge">
                本机保护已启用
              </span>
            </div>
            <div className="first-run-other-section" data-pencil-node="yom2R">
              <span className="first-run-section-label">选择接入方式</span>
              {channelOptions}
            </div>
            <small className="first-run-security-note" data-pencil-node="lLpUL">
              密钥安全保存在系统凭据库，仅用于连接你选择的服务。
            </small>
          </div>
        )}
        {apiVisited && (
          <div className="first-run-api" hidden={!apiStep}>
            <div className="first-run-guide-content">
              <div className="first-run-api-heading">
                <h2 ref={apiStep ? headingRef : undefined} tabIndex={-1}>
                  连接 API 服务
                </h2>
                <p>
                  填写服务地址，按需提供 API Key。保存后可在设置中管理这个连接。
                </p>
              </div>
              <ModelProviderSettings
                onboarding
                newConnection
                active={apiStep}
                onBusyChange={setApiBusy}
                onOpenGoogle={onOpenGoogle}
              />
            </div>
          </div>
        )}
      </div>
      <footer className="first-run-guide-footer">
        {error && <p role="alert">{error}</p>}
        {guideActions}
      </footer>
    </div>
  );
}
