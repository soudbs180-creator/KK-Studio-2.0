import CatalogSearchFooter from "./CatalogSearchFooter";
import CatalogSearchFilters from "./CatalogSearchFilters";
import { useRef, useState } from "react";
import {
  CANVAS_KIND_LABELS,
  type CanvasCollectionItem,
} from "../domain/canvasItems";
import { getAssetTags, type AssetFilter, type Asset } from "../domain/assets";
import type { CreationProject, SaveState } from "../features/creation/index.ts";
import UiIcon from "./UiIcon";
import CatalogSearchTabs, { type SearchTab } from "./CatalogSearchTabs";
export default function CatalogPanel({
  items,
  assets,
  onOpenAssets,
  saveState,
  onRetryRead,
  projects,
  onOpenProject,
  onOpenAsset,
  onLocate,
  onClose,
}: {
  items: CanvasCollectionItem[];
  assets: Asset[];
  onOpenAssets: (filter: Pick<AssetFilter, "query" | "type" | "tag">) => void;
  saveState: SaveState;
  onRetryRead: () => void;
  projects: CreationProject[];
  onOpenProject: (id: string) => void;
  onLocate: (id: string) => void;
  onOpenAsset: (asset: Asset) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<SearchTab>("全部");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [tag, setTag] = useState("all");
  const results = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const needle = query.trim().toLocaleLowerCase();
  const contains = (value: string) =>
    value.toLocaleLowerCase().includes(needle);
  const nodes = items.filter(
    (item) =>
      contains(
        `${item.title} ${item.description} ${item.prompt ?? ""} ${(item.tags ?? []).join(" ")}`,
      ) &&
      (kind === "all" || item.kind === kind) &&
      (tag === "all" || item.tags?.includes(tag)),
  );
  const resources = assets.filter(
    (asset) =>
      contains(`${asset.name} ${asset.tag} ${(asset.tags ?? []).join(" ")}`) &&
      (kind === "all" || asset.type === kind) &&
      (tag === "all" || asset.tag === tag || asset.tags?.includes(tag)),
  );
  const projectMatches = projects.filter(
    (project) =>
      contains(`${project.name} ${project.prompt}`) &&
      (kind === "all" || project.kind === kind) &&
      (tag === "all" || tab === "项目"),
  );
  const showNodes = tab === "全部" || tab === "画布";
  const showProjects = tab === "全部" || tab === "项目";
  const showResources = tab === "全部" || tab === "资产";
  const tags = Array.from(
    new Set([
      ...items.flatMap((item) => item.tags ?? []),
      ...assets.flatMap(getAssetTags),
    ]),
  ).filter(Boolean);
  const prompts =
    tab === "提示词"
      ? [
          ...nodes
            .filter((item) => item.prompt && contains(item.prompt))
            .map((item) => ({
              id: "node:" + item.id,
              text: item.prompt!,
              title: item.title,
              open: () => onLocate(item.id),
            })),
          ...projectMatches
            .filter((project) => project.prompt && contains(project.prompt))
            .map((project) => ({
              id: "project:" + project.id,
              text: project.prompt,
              title: project.name,
              open: () => onOpenProject(project.id),
            })),
        ]
      : [];
  const matchingTags = tab === "标签" ? tags.filter(contains) : [];
  const count =
    (showNodes ? nodes.length : 0) +
    (showProjects ? projectMatches.length : 0) +
    (showResources ? resources.length : 0) +
    prompts.length +
    matchingTags.length;
  const loading = saveState === "loading";
  const readFailed = saveState === "read_error";
  return (
    <section
      className="catalog-panel"
      aria-label="全局搜索结果"
      data-testid="catalog-panel"
      data-pencil-node="av3nU"
    >
      <header className="workspace-page-heading">
        <h2>全局搜索</h2>
        <small className="search-key-hint">Esc 返回</small>
        <button
          type="button"
          className="workspace-back"
          aria-label="返回搜索来源"
          title="返回工作区"
          onClick={onClose}
        >
          <UiIcon name="arrow-left" size={16} />
        </button>
      </header>
      <label className="catalog-search">
        <UiIcon name="search" />
        <input
          ref={searchInput}
          autoFocus
          data-initial-focus
          aria-label="搜索内容"
          placeholder="搜索资产、项目、画布、提示词或标签"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            const first =
              results.current?.querySelector<HTMLButtonElement>(
                ".catalog-result",
              );
            if (event.key === "ArrowDown") {
              event.preventDefault();
              first?.focus();
            }
            if (event.key === "Enter") {
              event.preventDefault();
              first?.click();
            }
          }}
        />
        <kbd className="search-key-hint">Ctrl / ⌘ K</kbd>
      </label>
      <CatalogSearchTabs tab={tab} setTab={setTab} />
      <CatalogSearchFilters
        kind={kind}
        tag={tag}
        tab={tab}
        tags={tags}
        setTag={setTag}
        setKind={setKind}
      />
      <div
        ref={results}
        className="catalog-body"
        role="tabpanel"
        aria-label={tab}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          const buttons = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>(
              ".catalog-result",
            ),
          );
          const index = buttons.indexOf(event.target as HTMLButtonElement);
          if (index < 0) return;
          event.preventDefault();
          buttons[
            (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) %
              buttons.length
          ]?.focus();
        }}
      >
        <div className="catalog-results">
          {showNodes &&
            nodes.map((item) => (
              <button
                type="button"
                key={`node:${item.id}`}
                className="catalog-result"
                onClick={() => onLocate(item.id)}
              >
                <UiIcon
                  name={item.kind === "file" ? "file-text" : item.kind}
                  size={24}
                />
                <span>
                  <strong>{item.title}</strong>
                  <small>{item.prompt || item.description}</small>
                </span>
                <small>画布 · {CANVAS_KIND_LABELS[item.kind]}</small>
              </button>
            ))}
          {showProjects &&
            projectMatches.map((project) => (
              <button
                type="button"
                key={`project:${project.id}`}
                className="catalog-result"
                onClick={() => onOpenProject(project.id)}
              >
                <UiIcon name="folder" size={24} />
                <span>
                  <strong>{project.name}</strong>
                  <small>{project.items.length} 个画布节点</small>
                </span>
                <small>本地项目</small>
              </button>
            ))}
          {showResources &&
            resources.map((asset) => (
              <button
                type="button"
                key={`asset:${asset.id}`}
                className="catalog-result"
                onClick={() => onOpenAsset(asset)}
              >
                <UiIcon
                  name={asset.type === "subject" ? "image" : asset.type}
                  size={24}
                />
                <span>
                  <strong>{asset.name}</strong>
                  <small>{asset.tag}</small>
                </span>
                <small>已加载资源</small>
              </button>
            ))}
          {prompts.map((p) => (
            <button
              type="button"
              key={p.id}
              className="catalog-result"
              onClick={p.open}
            >
              <UiIcon name="text" size={24} />
              <span>
                <strong>{p.title}</strong>
                <small>{p.text}</small>
              </span>
              <small>提示词</small>
            </button>
          ))}
          {matchingTags.map((name) => (
            <button
              type="button"
              key={name}
              className="catalog-result"
              onClick={() => {
                setTab("全部");
                setQuery("");
                setKind("all");
                setTag(name);
              }}
            >
              <UiIcon name="tag" size={24} />
              <span>
                <strong>{name}</strong>
              </span>
            </button>
          ))}
          {readFailed && (
            <div className="catalog-search-feedback" role="alert">
              <span>工作区读取失败</span>
              <button
                className="ui-button"
                type="button"
                onClick={() => {
                  searchInput.current?.focus();
                  onRetryRead();
                }}
              >
                重新读取
              </button>
            </div>
          )}
          {!count && !readFailed && (
            <p className="catalog-no-results" role="status">
              {loading ? "正在读取工作区…" : "没有找到结果"}
            </p>
          )}
        </div>
      </div>
      <CatalogSearchFooter
        count={count}
        partial={loading || readFailed}
        onOpenAssets={() =>
          onOpenAssets({ query, type: kind, tag: tab === "项目" ? "all" : tag })
        }
      />
    </section>
  );
}
