import { useState } from "react";
import type { WorkflowRecord } from "../../domain/comfyWorkflow.ts";
import { buildMultiShot, type VideoShot } from "./multiShotVideo.ts";
export default function MultiShotParameters({
  record,
  shots,
  onChange,
  disabled,
}: {
  record: WorkflowRecord;
  shots: VideoShot[];
  onChange: (record: WorkflowRecord) => void;
  disabled: boolean;
}) {
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(0);
  function save(next: VideoShot[]) {
    try {
      onChange({
        ...record,
        workflow: buildMultiShot(next, record.workflow),
        updatedAt: Date.now(),
      });
      setError("");
      return true;
    } catch (e) {
      setError(String(e));
      return false;
    }
  }
  function move(index: number, offset: number) {
    const next = [...shots];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    if (save(next)) setSelected(index + offset);
  }
  return (
    <fieldset
      className="comfy-parameters multi-shot-editor"
      disabled={disabled}
    >
      <legend>多镜头视频</legend>
      {shots.map((s, i) => (
        <section key={i} aria-label={"镜头 " + (i + 1)}>
          <button
            type="button"
            aria-expanded={i === selected}
            className="shot-heading"
            onClick={() => setSelected(i === selected ? -1 : i)}
          >
            <span>镜头 {i + 1}</span>
            <span>{s.seconds} 秒</span>
          </button>
          {i === selected && (
            <div className="shot-fields">
              <label>
                镜头 {i + 1} 提示词
                <textarea
                  defaultValue={s.prompt}
                  key={s.prompt}
                  onBlur={(e) => {
                    if (
                      s.prompt !== e.target.value &&
                      !save(
                        shots.map((x, n) =>
                          n === i ? { ...x, prompt: e.target.value } : x,
                        ),
                      )
                    )
                      e.currentTarget.value = s.prompt;
                  }}
                />
              </label>
              <label>
                镜头 {i + 1} 秒数
                <input
                  type="number"
                  min="1"
                  max="10"
                  defaultValue={s.seconds}
                  key={s.seconds}
                  onBlur={(e) => {
                    if (
                      s.seconds !== e.target.valueAsNumber &&
                      !save(
                        shots.map((x, n) =>
                          n === i
                            ? { ...x, seconds: e.target.valueAsNumber }
                            : x,
                        ),
                      )
                    )
                      e.currentTarget.value = String(s.seconds);
                  }}
                />
              </label>
              <details>
                <summary>镜头操作</summary>
                <button type="button" disabled={!i} onClick={() => move(i, -1)}>
                  上移镜头
                </button>
                <button
                  type="button"
                  disabled={i === shots.length - 1}
                  onClick={() => move(i, 1)}
                >
                  下移镜头
                </button>
                <button
                  type="button"
                  disabled={shots.length === 1}
                  onClick={() => {
                    if (save(shots.filter((_, n) => n !== i)))
                      setSelected(Math.min(i, shots.length - 2));
                  }}
                >
                  移除镜头
                </button>
              </details>
            </div>
          )}
        </section>
      ))}
      <div className="shot-footer">
        <button
          type="button"
          disabled={shots.length >= 8}
          onClick={() => {
            if (save([...shots, { prompt: shots.at(-1)!.prompt, seconds: 2 }]))
              setSelected(shots.length);
          }}
        >
          添加镜头
        </button>
        <output>
          {shots.length} 镜 · 共 {shots.reduce((sum, s) => sum + s.seconds, 0)}{" "}
          秒
        </output>
      </div>
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
