import { useState } from "react";
import type { WorkflowRecord } from "../../domain/comfyWorkflow.ts";
import { buildGifWorkflow } from "./multiShotVideo.ts";
import { gifSettings, gifSizes, type GifSettings } from "./gifSettings.ts";

export default function GifParameters({
  record,
  settings,
  onChange,
  disabled,
}: {
  record: WorkflowRecord;
  settings: GifSettings;
  onChange: (record: WorkflowRecord) => void;
  disabled: boolean;
}) {
  const [error, setError] = useState("");
  const prompt = String(record.workflow.guide1?.inputs?.prompt ?? "");
  function save(next: GifSettings, text = prompt) {
    const result = gifSettings.safeParse(next);
    if (!result.success || !text.trim() || text.length > 4000) {
      setError("请填写提示词并检查帧数与每帧时长。");
      return false;
    }
    onChange({
      ...record,
      updatedAt: Date.now(),
      workflow: buildGifWorkflow(text, result.data, record.workflow),
    });
    setError("");
    return true;
  }
  return (
    <fieldset className="comfy-parameters" disabled={disabled}>
      <legend>循环动图</legend>
      <label>
        提示词
        <textarea
          rows={2}
          key={prompt}
          defaultValue={prompt}
          maxLength={4000}
          onBlur={(e) => {
            if (e.target.value !== prompt && !save(settings, e.target.value))
              e.target.value = prompt;
          }}
        />
      </label>
      <label>
        画幅
        <select
          value={settings.size}
          onChange={(e) => {
            const size = gifSizes.find((value) => value === e.target.value);
            if (size)
              save({
                ...settings,
                size,
                frames: Math.min(settings.frames, size === "768x768" ? 12 : 16),
              });
          }}
        >
          {gifSizes.map((size) => (
            <option key={size} value={size}>
              {size.replace("x", " × ")}
            </option>
          ))}
        </select>
      </label>
      {(["frames", "delayMs"] as const).map((key) => {
        const frames = key === "frames";
        const max = frames ? (settings.size === "768x768" ? 12 : 16) : 2000;
        return (
          <label key={key}>
            {frames ? "输出帧数" : "每帧时长（毫秒）"}
            <input
              type="number"
              key={settings[key]}
              defaultValue={settings[key]}
              min={frames ? 2 : 20}
              max={max}
              step={frames ? 1 : 10}
              onBlur={(e) => {
                const value = e.currentTarget.valueAsNumber;
                if (value !== settings[key]) {
                  if (save({ ...settings, [key]: value }))
                    e.currentTarget.value = String(
                      frames ? value : Math.round(value / 10) * 10,
                    );
                  else e.currentTarget.value = String(settings[key]);
                }
              }}
            />
          </label>
        );
      })}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
