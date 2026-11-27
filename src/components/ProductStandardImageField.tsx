import type { VisualInputImage } from "./ProductProfileForm";

export default function ProductStandardImageField({
  images,
  assetId,
  unverified,
}: {
  images: VisualInputImage[];
  assetId?: string;
  unverified?: string[];
}) {
  const fixed = unverified !== undefined;
  return (
    <>
      {fixed && <input type="hidden" name="canonical" value={assetId} />}
      <label>
        产品标准图
        <select
          name={fixed ? undefined : "canonical"}
          defaultValue={assetId ?? ""}
          disabled={fixed}
          required={!fixed}
        >
          <option value="" disabled>
            从当前画布选择
          </option>
          {assetId && !images.some(({ id }) => id === assetId) && (
            <option value={assetId}>沿用已归档标准图</option>
          )}
          {images.map(({ id, title }) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
      {fixed && (
        <p role="status" data-pencil-node="xLMYx">
          分析草稿未保存，请核对后保存。
        </p>
      )}
      {!!unverified?.length && (
        <details>
          <summary>待核对 · {unverified.length} 项</summary>
          <ul className="visual-inputs-list">
            {unverified.map((detail, index) => (
              <li key={index}>{detail}</li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
