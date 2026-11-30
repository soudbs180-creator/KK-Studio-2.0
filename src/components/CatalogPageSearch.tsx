import { useRef } from "react";
import UiIcon from "./UiIcon";

export default function CatalogPageSearch({
  label,
  value,
  clearable,
  onChange,
}: {
  label: string;
  value: string;
  clearable: boolean;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      className="catalog-page-search"
      data-pencil-node={clearable ? "F8qQRX" : "F4kNp"}
    >
      <label className="catalog-page-search-field">
        <UiIcon name="search" size={16} />
        <input
          ref={input}
          aria-label={label}
          value={value}
          placeholder={label}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      </label>
      {clearable && value && (
        <button
          type="button"
          className="project-library-clear-search"
          aria-label="清空搜索"
          onClick={() => {
            onChange("");
            input.current?.focus();
          }}
        >
          <UiIcon name="x" size={16} />
        </button>
      )}
    </div>
  );
}
