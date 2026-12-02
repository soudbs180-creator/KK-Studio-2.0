export const SEARCH_TABS = [
  "全部",
  "资产",
  "项目",
  "画布",
  "提示词",
  "标签",
] as const;
export type SearchTab = (typeof SEARCH_TABS)[number];
export default function CatalogSearchTabs({
  tab,
  setTab,
}: {
  tab: SearchTab;
  setTab: (tab: SearchTab) => void;
}) {
  return (
    <div className="catalog-tabs" role="tablist" aria-label="搜索分类">
      {SEARCH_TABS.map((name, index) => (
        <button
          type="button"
          key={name}
          role="tab"
          aria-selected={tab === name}
          tabIndex={tab === name ? 0 : -1}
          onClick={() => setTab(name)}
          onKeyDown={(event) => {
            const next =
              event.key === "ArrowRight"
                ? (index + 1) % SEARCH_TABS.length
                : event.key === "ArrowLeft"
                  ? (index + SEARCH_TABS.length - 1) % SEARCH_TABS.length
                  : event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? SEARCH_TABS.length - 1
                      : undefined;
            if (next !== undefined) {
              event.preventDefault();
              setTab(SEARCH_TABS[next]);
              (
                event.currentTarget.parentElement?.children[next] as HTMLElement
              )?.focus();
            }
          }}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
