import { useState } from "react";
import type { CompositionVersion } from "../../domain/projectRecords.ts";
export default function CompositionProperties({
  version,
  count,
  edit,
}: {
  version: CompositionVersion;
  count: number;
  edit: (action: string, fields: Record<string, unknown>) => Promise<boolean>;
}) {
  const [key, setKey] = useState(""),
    [value, setValue] = useState("");
  return (
    <>
      <p>项目中第 {version.position + 1} 个组合</p>
      <button
        disabled={version.position <= 0}
        onClick={() => void edit("move", { position: version.position - 1 })}
      >
        前移组合
      </button>
      <button
        disabled={version.position >= count - 1}
        onClick={() => void edit("move", { position: version.position + 1 })}
      >
        后移组合
      </button>
      <dl>
        {Object.entries(version.attributes).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>
              {v}{" "}
              <button
                onClick={() => void edit("set_attributes", { unset: [k] })}
              >
                移除属性 {k}
              </button>
            </dd>
          </div>
        ))}
      </dl>
      <label>
        属性名
        <input value={key} onChange={(e) => setKey(e.target.value)} />
      </label>
      <label>
        属性值
        <input value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <button
        disabled={!key.trim()}
        onClick={() =>
          void edit("set_attributes", { attributes: { [key.trim()]: value } })
        }
      >
        保存属性
      </button>
    </>
  );
}
