import { useEffect, useState } from "react";
import type { ShortcutScope } from "../../features/settings/index.ts";
import { checkConflict, keysFromEvent } from "../../features/settings/index.ts";

interface KeystrokeRecorderProps {
  shortcutId: string;
  name: string;
  scope: ShortcutScope;
  currentKeys: readonly string[];
  onSave: (keys: string[]) => void;
  onReset?: () => void;
  disabled?: boolean;
}

export default function KeystrokeRecorder({
  shortcutId,
  name,
  scope,
  currentKeys,
  onSave,
  onReset,
  disabled = false,
}: KeystrokeRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isRecording) return;

    function handleKeyDown(e: KeyboardEvent) {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        setIsRecording(false);
        setError(null);
        return;
      }

      if (["Control", "Alt", "Shift", "Meta"].includes(e.key) || e.isComposing)
        return;
      const candidate = keysFromEvent(e);
      const conflict = checkConflict(candidate, scope, shortcutId);

      if (conflict.hasConflict) {
        setError(conflict.reason ?? "按键组合冲突");
      } else {
        setError(null);
        setIsRecording(false);
        onSave(candidate);
      }
    }

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
    };
  }, [isRecording, scope, shortcutId, onSave]);

  return (
    <div className="keystroke-recorder">
      <button
        type="button"
        className="settings-action secondary"
        aria-label={
          isRecording
            ? "取消录入"
            : `修改${name}快捷键，${currentKeys.join(" + ")}`
        }
        aria-pressed={isRecording}
        disabled={disabled}
        onBlur={() => {
          setIsRecording(false);
          setError(null);
        }}
        onClick={() => {
          setError(null);
          setIsRecording(!isRecording);
        }}
      >
        {isRecording ? "按下组合键（Esc 取消）" : currentKeys.join(" + ")}
      </button>
      {onReset && (
        <button
          type="button"
          className="settings-action secondary"
          disabled={disabled}
          onClick={onReset}
        >
          重置
        </button>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
