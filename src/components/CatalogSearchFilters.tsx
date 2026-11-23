import { CANVAS_KIND_LABELS } from "../domain/canvasItems";
export default function CatalogSearchFilters({
  kind,
  tag,
  tab,
  tags,
  setTag,
  setKind,
}: {
  kind: string;
  tag: string;
  tab: string;
  tags: string[];
  setTag: (tag: string) => void;
  setKind: (kind: string) => void;
}) {
  return (
    <details className="catalog-search-options">
      <summary>
        {kind !== "all" || (tab !== "项目" && tag !== "all")
          ? "筛选（已启用）"
          : "筛选"}
      </summary>
      <div className="catalog-filters">
        <label>
          类型
          <select
            aria-label="搜索类型"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
          >
            <option value="all">全部类型</option>
            <option value="subject">主体素材</option>
            {Object.entries(CANVAS_KIND_LABELS).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          标签
          <select
            aria-label="搜索标签"
            value={tab === "项目" ? "all" : tag}
            disabled={tab === "项目"}
            onChange={(event) => setTag(event.target.value)}
          >
            <option value="all">全部标签</option>
            {tags.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </details>
  );
}
