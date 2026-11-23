import type { CSSProperties } from "react";
import type {
  ReferenceDiagnosis,
  ReferenceRegion,
} from "../features/agent/index.ts";

export default function ReferenceProtectionPreview({
  diagnosis,
  onChange,
}: {
  diagnosis: ReferenceDiagnosis;
  onChange: (diagnosis: ReferenceDiagnosis) => void;
}) {
  const groups = [
    { field: "logos", label: "LOGO 保护区" },
    { field: "copy", label: "文案保护区" },
  ] as const;
  const axes = [
    ["x", "左"],
    ["y", "上"],
    ["width", "宽"],
    ["height", "高"],
  ] as const;
  function update(
    field: "logos" | "copy",
    index: number,
    axis: keyof ReferenceRegion,
    value: number,
  ) {
    const regions = diagnosis[field].map((region, i) =>
      i === index ? { ...region, [axis]: value } : region,
    );
    onChange({ ...diagnosis, [field]: regions });
  }
  const annotations = [
    ...(diagnosis.subject
      ? [{ name: "产品主体", bounds: diagnosis.subject }]
      : []),
    ...groups.flatMap(({ field, label }) =>
      diagnosis[field].map((bounds) => ({ name: label, bounds })),
    ),
  ];
  return (
    <>
      <div
        className="reference-replacement-preview"
        style={
          {
            "--reference-preview-ratio": diagnosis.width / diagnosis.height,
          } as CSSProperties
        }
      >
        <img src={diagnosis.preview} alt="参考原图" />
        {annotations.map(({ name, bounds }, index) => (
          <span
            key={index}
            title={name}
            aria-hidden="true"
            data-protected={name !== "产品主体"}
            style={{
              left: bounds.x * 100 + "%",
              top: bounds.y * 100 + "%",
              width: bounds.width * 100 + "%",
              height: bounds.height * 100 + "%",
            }}
          />
        ))}
      </div>
      <p>保留原 LOGO、主体外像素和已有可编辑文案。</p>
      <details>
        <summary>调整保护区</summary>
        {groups.map(({ field, label }) => (
          <fieldset key={field}>
            <legend>{label}</legend>
            {diagnosis[field].map((region, index) => (
              <div className="reference-replacement-coordinates" key={index}>
                {axes.map(([axis, direction]) => (
                  <label key={axis}>
                    {direction}%
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      aria-label={label + " " + (index + 1) + " " + direction}
                      value={Number((region[axis] * 100).toFixed(2))}
                      onChange={(event) =>
                        update(
                          field,
                          index,
                          axis,
                          Number(event.target.value) / 100,
                        )
                      }
                    />
                  </label>
                ))}
                <button
                  type="button"
                  className="kk-button kk-button--tertiary"
                  onClick={() =>
                    onChange({
                      ...diagnosis,
                      [field]: diagnosis[field].filter((_, i) => i !== index),
                    })
                  }
                >
                  移除{label}
                </button>
              </div>
            ))}
            {diagnosis[field].length < 16 && (
              <button
                type="button"
                className="kk-button kk-button--secondary"
                onClick={() =>
                  onChange({
                    ...diagnosis,
                    [field]: [
                      ...diagnosis[field],
                      { x: 0.1, y: 0.1, width: 0.15, height: 0.15 },
                    ],
                  })
                }
              >
                新增{label}
              </button>
            )}
          </fieldset>
        ))}
      </details>
    </>
  );
}
