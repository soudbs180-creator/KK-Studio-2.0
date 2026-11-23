import GifParameters from "./GifParameters.tsx";
import { readGif } from "./gifSettings.ts";
import { readSong } from "./songWorkflow.ts";
import { readVideoShots } from "./multiShotVideo.ts";
import MultiShotParameters from "./MultiShotParameters";
import { useEffect, useId, useRef, useState } from "react";
import type { WorkflowRecord } from "../../domain/comfyWorkflow.ts";
import {
  workflowParameters,
  updateWorkflowParameter,
} from "./workflowParameters.ts";

function NumberField({
  value,
  change,
  ...props
}: {
  id: string;
  title: string;
  value: number;
  min?: number;
  max?: number;
  step: number;
  change: (n: number) => boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current && document.activeElement !== ref.current)
      ref.current.value = String(value);
  }, [value]);
  return (
    <input
      ref={ref}
      {...props}
      type="number"
      defaultValue={value}
      onChange={(e) => {
        if (
          e.currentTarget.validity.valid &&
          Number.isFinite(e.currentTarget.valueAsNumber)
        )
          change(e.currentTarget.valueAsNumber);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        const field = e.currentTarget;
        if (field.valueAsNumber !== value && !change(field.valueAsNumber))
          field.value = String(value);
      }}
    />
  );
}
export function mediaFormTitle(graph: WorkflowRecord["workflow"]) {
  if (readGif(graph)) return "循环动图";
  if (readSong(graph)) return "歌曲";
}
export default function ComfyWorkflowParameters({
  record,
  onChange,
  disabled = false,
}: {
  record: WorkflowRecord;
  onChange: (record: WorkflowRecord) => void;
  disabled?: boolean;
}) {
  const prefix = useId();
  const [error, setError] = useState("");
  const gif = readGif(record.workflow);
  if (gif)
    return (
      <GifParameters
        record={record}
        settings={gif}
        onChange={onChange}
        disabled={disabled}
      />
    );
  const shots = readVideoShots(record.workflow);
  if (shots)
    return (
      <MultiShotParameters
        record={record}
        shots={shots}
        onChange={onChange}
        disabled={disabled}
      />
    );
  const parameters = workflowParameters(record.workflow);
  return (
    <fieldset className="comfy-parameters" disabled={disabled}>
      <legend>参数微调</legend>
      {record.needsConversion ? (
        <p>先进入原生工作流并同步，或导入 API JSON。</p>
      ) : (
        parameters.map((parameter) => {
          const id = `${prefix}-${parameter.nodeId}-${parameter.input}`;
          const props = {
            id,
            title: `${parameter.label} · 节点 ${parameter.nodeId}`,
          };
          const change = (value: string | number) => {
            try {
              onChange({
                ...record,
                workflow: updateWorkflowParameter(
                  record.workflow,
                  parameter.nodeId,
                  parameter.input,
                  value,
                ),
                updatedAt: Date.now(),
              });
              setError("");
              return true;
            } catch (error) {
              setError(error instanceof Error ? error.message : String(error));
              return false;
            }
          };
          return (
            <label key={id} htmlFor={id}>
              <span>
                {parameter.label}
                <small> #{parameter.nodeId}</small>
              </span>
              {parameter.multiline ? (
                <textarea
                  {...props}
                  rows={parameter.input === "lyrics" ? 4 : 2}
                  value={parameter.value}
                  onChange={(event) => change(event.target.value)}
                />
              ) : typeof parameter.value === "number" ? (
                <NumberField
                  {...props}
                  value={parameter.value}
                  min={parameter.min}
                  max={parameter.max}
                  step={parameter.step ?? 1}
                  change={change}
                />
              ) : (
                <input
                  {...props}
                  type="text"
                  value={parameter.value}
                  onChange={(event) => change(event.target.value)}
                />
              )}
            </label>
          );
        })
      )}
      {!record.needsConversion && !parameters.length && (
        <p>此工作流没有可直接微调的标量参数，可进入原生编辑器修改。</p>
      )}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
