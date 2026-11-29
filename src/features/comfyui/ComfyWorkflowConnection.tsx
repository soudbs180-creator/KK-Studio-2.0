import { useState } from "react";
import { DEFAULT_COMFY_ENDPOINT } from "./comfyEndpoint.ts";
export default function ComfyWorkflowConnection({
  endpoint,
  disabled,
  onConnect,
  onStart,
}: {
  endpoint?: string;
  disabled: boolean;
  onConnect: (endpoint: string) => void;
  onStart?: () => void;
}) {
  const [value, setValue] = useState(endpoint ?? DEFAULT_COMFY_ENDPOINT);
  return (
    <details className="comfy-connection">
      <summary>本地连接设置</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onConnect(value);
        }}
      >
        <fieldset className="comfy-parameters" disabled={disabled}>
          <label>
            <span>ComfyUI 地址</span>
            <input
              aria-label="ComfyUI 地址"
              type="url"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              required
            />
          </label>
          <button className="kk-button kk-button--secondary" type="submit">
            连接本机服务
          </button>
        </fieldset>
        {onStart && (
          <button
            disabled={disabled}
            className="kk-button kk-button--secondary"
            type="button"
            onClick={onStart}
          >
            启动 KK 托管服务
          </button>
        )}
      </form>
    </details>
  );
}

export function getComfyStatusText(
  status: { ready: boolean; owned: boolean },
  message: string,
  savedRoot: string | null,
): string {
  if (message) return message;
  if (status.ready) return "已连接 · 模型由工作流决定";
  if (status.owned) return "后台启动中";
  if (savedRoot) return `未连接 · 已记忆路径 (${savedRoot})`;
  return "未连接 · 选择本地目录";
}

interface ComfyOfflineActionsProps {
  desktop: boolean;
  status: { ready: boolean; owned: boolean };
  working: boolean;
  savedRoot: string | null;
  guideOpen: boolean;
  onStartSaved: () => void;
  onChoose: () => void;
  onToggleGuide: () => void;
}

export function ComfyOfflineActions({
  desktop,
  status,
  working,
  savedRoot,
  guideOpen,
  onStartSaved,
  onChoose,
  onToggleGuide,
}: ComfyOfflineActionsProps) {
  if (status.ready) return null;
  return (
    <>
      {savedRoot && !status.owned && (
        <button
          className="kk-button kk-button--secondary"
          disabled={!desktop || working}
          onClick={onStartSaved}
          title={`从已记忆路径启动：${savedRoot}`}
        >
          启动记忆目录
        </button>
      )}
      <button
        className="kk-button kk-button--secondary"
        disabled={!desktop || working || status.owned}
        onClick={onChoose}
      >
        选择目录
      </button>
      {desktop && (
        <button
          className="kk-button kk-button--secondary"
          type="button"
          aria-expanded={guideOpen}
          onClick={onToggleGuide}
        >
          未安装？获取 ComfyUI
        </button>
      )}
    </>
  );
}
