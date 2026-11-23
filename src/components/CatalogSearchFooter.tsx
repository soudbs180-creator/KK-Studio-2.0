import UiIcon from "./UiIcon";

export default function CatalogSearchFooter({
  count,
  partial,
  onOpenAssets,
}: {
  count: number;
  partial: boolean;
  onOpenAssets: () => void;
}) {
  return (
    <footer className="catalog-footer">
      <span>
        {partial && "已加载 "}
        {count} 项{count > 0 && " · ↑ ↓ 选择 · Enter 打开"}
      </span>
      <button
        type="button"
        className="kk-button kk-button--tertiary"
        onClick={onOpenAssets}
      >
        <UiIcon name="archive" size={14} /> 打开资产管理
      </button>
    </footer>
  );
}
