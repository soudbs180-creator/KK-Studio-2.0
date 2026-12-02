export default function AssetEmpty({
  trash,
  searchingArchive,
  filtered,
  section,
  disabledReason,
  clearFilters,
}: {
  trash: boolean;
  searchingArchive: boolean;
  filtered: boolean;
  section: string;
  disabledReason?: string;
  clearFilters: () => void;
}) {
  return (
    <div
      className="asset-empty"
      data-pencil-node={!trash && filtered ? "AjVj5" : undefined}
    >
      <h3>
        {trash
          ? "垃圾箱为空"
          : searchingArchive
            ? "正在搜索本地素材库…"
            : filtered
              ? "没有找到匹配的资产"
              : section === "liked"
                ? "当前范围内还没有喜欢的单项内容"
                : "当前范围内暂无资产"}
      </h3>
      {trash && <p>{disabledReason ?? "已删除的素材可在这里还原。"}</p>}
      {!trash && filtered && (
        <button className="primary-button" onClick={clearFilters}>
          清除筛选
        </button>
      )}
    </div>
  );
}
