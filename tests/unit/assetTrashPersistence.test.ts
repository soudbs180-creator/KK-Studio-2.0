import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import {
  Children,
  createElement,
  isValidElement,
  type ReactElement,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import type { Asset } from "../../src/domain/assets.ts";

const exports =
  {} as typeof import("../../src/components/assets/AssetTrashActions.tsx");
const compiled = ts.transpileModule(
  readFileSync(
    new URL(
      "../../src/components/assets/AssetTrashActions.tsx",
      import.meta.url,
    ),
    "utf8",
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  },
);
runInNewContext(compiled.outputText, {
  exports,
  require: createRequire(import.meta.url),
});
const asset = { id: "synthetic", name: "原始素材", type: "image" } as Asset;

function loadComponent<T>(
  file: URL,
  reactOverride?: Record<string, unknown>,
): T {
  const compiled = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  const exports = {};
  runInNewContext(compiled.outputText, {
    exports,
    require: (name: string) => {
      if (name === "react" && reactOverride) {
        return { ...createRequire(file)(name), ...reactOverride };
      }
      if (!name.startsWith(".") || name.endsWith(".ts"))
        return createRequire(file)(name);
      const extension = existsSync(new URL(`${name}.tsx`, file))
        ? ".tsx"
        : ".ts";
      return loadComponent(new URL(`${name}${extension}`, file));
    },
  });
  return exports as T;
}

function findElement(
  element: ReactElement,
  matches: (element: ReactElement) => boolean,
): ReactElement | undefined {
  if (matches(element)) return element;
  for (const child of Children.toArray(element.props.children)) {
    if (!isValidElement(child)) continue;
    const found = findElement(child, matches);
    if (found) return found;
  }
}

test("real trash hook and controls refuse operations without durable ports", async () => {
  const messages: string[] = [];
  let mutations = 0;
  let trash: ReturnType<typeof exports.useAssetTrash>;
  function Harness() {
    trash = exports.useAssetTrash({
      onRestoreAsset: () => {
        mutations++;
      },
      setMessage: (message) => messages.push(message),
    });
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  await trash!.handleSoftDelete(asset);
  await trash!.handleRestore(asset.id);
  await trash!.handlePermanentDelete(asset.id);
  assert.equal(mutations, 0);
  assert.ok(
    messages.every(
      (message) =>
        !message.includes("已移入") &&
        !message.includes("已还原") &&
        !message.includes("已彻底"),
    ),
  );
  assert.deepEqual(Array.from(trash!.trashedIds), []);
  const { default: SelectionActions } = loadComponent<
    typeof import("../../src/components/assets/AssetSelectionActions.tsx")
  >(
    new URL(
      "../../src/components/assets/AssetSelectionActions.tsx",
      import.meta.url,
    ),
  );
  const controls = renderToStaticMarkup(
    createElement(SelectionActions, {
      selected: [asset],
      trash: false,
      onRemove: trash!.handleSoftDelete,
      onRestore: trash!.handleRestore,
      onApplied: () => {},
      disabledReason: trash!.disabledReason,
    }),
  );
  assert.match(controls, /disabled=""/);
  assert.match(controls, /持久/);
});

test("soft delete and restore unlock without permanent purge port", async () => {
  const messages: string[] = [];
  const deleted: string[] = [];
  const restored: string[] = [];
  let trash: ReturnType<typeof exports.useAssetTrash>;
  function Harness() {
    trash = exports.useAssetTrash({
      onDeleteAsset: (id) => {
        deleted.push(id);
      },
      onRestoreAsset: (id) => {
        restored.push(id);
      },
      setMessage: (message) => messages.push(message),
    });
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  assert.equal(trash!.disabledReason, undefined);
  assert.match(trash!.permanentDisabledReason ?? "", /引用检查/);
  await trash!.handleSoftDelete(asset);
  await trash!.handleRestore(asset.id);
  await trash!.handlePermanentDelete(asset.id);
  assert.deepEqual(deleted, [asset.id]);
  assert.deepEqual(restored, [asset.id]);
  assert.equal(messages.at(-1)?.includes("彻底"), false);
  assert.match(messages.at(-1)!, /引用检查|暂不可用/);
});

test("real trash hook waits for the persistence acknowledgement and reports failed writes", async () => {
  const messages: string[] = [];
  let acknowledge!: () => void;
  const saved = new Promise<void>((resolve) => {
    acknowledge = resolve;
  });
  let trash: ReturnType<typeof exports.useAssetTrash>;
  function Harness() {
    trash = exports.useAssetTrash({
      setMessage: (message) => messages.push(message),
      onDeleteAsset: () => saved,
      onRestoreAsset: () => {
        throw new Error("synthetic write failure");
      },
      onPermanentlyDeleteAsset: () => {},
    });
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  const pending = trash!.handleSoftDelete(asset);
  assert.deepEqual(messages, []);
  acknowledge();
  await pending;
  assert.equal(messages.at(-1), "素材已移入垃圾箱");
  await trash!.handleRestore(asset.id);
  assert.match(messages.at(-1)!, /失败/);
  assert.deepEqual(Array.from(trash!.trashedIds), []);
});

test("asset navigation preserves accessible state, filters and view callbacks without duplicating the file list", () => {
  const { default: Navigation } = loadComponent<
    typeof import("../../src/components/assets/AssetPanelNavigation.tsx")
  >(
    new URL(
      "../../src/components/assets/AssetPanelNavigation.tsx",
      import.meta.url,
    ),
  );
  const events: unknown[] = [];
  const source = Array.from({ length: 5 }, (_, index) => ({
    ...asset,
    id: `asset-${index}`,
    name: `素材 ${index}`,
    tag: "人物",
  }));
  const props = {
    compact: true,
    tab: "trash" as const,
    view: "list" as const,
    filter: { query: "原始", type: "all", tag: "all", days: 0 },
    sourceFilter: "collection",
    source,
    selected: "asset-1",
    onClose: () => events.push("close"),
    onToggleCompact: () => events.push("compact"),
    onTab: (tab: string) => events.push(tab),
    onView: (view: string) => events.push(view),
    onFilter: (patch: unknown) => events.push(patch),
    onSource: (source: string) => events.push(source),
    onOpen: (asset: Asset) => events.push(asset.id),
  };
  const markup = renderToStaticMarkup(createElement(Navigation, props));
  assert.match(
    markup,
    /class="asset-tabs" role="tablist" aria-label="资源范围"/,
  );
  assert.match(
    markup,
    /aria-label="垃圾箱" title="垃圾箱" aria-selected="true"/,
  );
  assert.match(markup, /aria-label="列表视图" aria-pressed="true"/);
  assert.match(markup, /aria-label="网格视图" aria-pressed="false"/);
  assert.match(markup, /aria-label="搜索文件"[^>]+value="原始"/);
  for (const label of ["类型筛选", "标签筛选", "时间筛选", "来源筛选"])
    assert.ok(markup.includes(`aria-label="${label}"`));
  assert.match(
    markup,
    /<option value="collection" selected="">本地集合<\/option>/,
  );
  assert.doesNotMatch(markup, /asset-file-nav|file-square/);

  const tree = Navigation(props);
  for (const label of ["垃圾箱", "网格视图"])
    findElement(
      tree,
      (element) => element.props["aria-label"] === label,
    )!.props.onClick();
  findElement(
    tree,
    (element) => element.props["aria-label"] === "搜索文件",
  )!.props.onChange({
    target: { value: "新查询" },
  });
  assert.deepEqual(events.slice(0, 2), ["trash", "grid"]);
  assert.equal((events[2] as { query: string }).query, "新查询");
  const { default: Header } = loadComponent<
    typeof import("../../src/components/assets/AssetPanelHeader.tsx")
  >(
    new URL(
      "../../src/components/assets/AssetPanelHeader.tsx",
      import.meta.url,
    ),
  );
  const toggle = {
    onToggle: () => events.push("toggle"),
    collapsed: true,
    onClose: props.onClose,
  };
  const header = renderToStaticMarkup(createElement(Header, toggle));
  assert.match(header, /aria-expanded="false" aria-label="展开资产面板"/);
  assert.match(header, /aria-label="关闭资产管理"/);
  const expanded = renderToStaticMarkup(
    createElement(Header, { ...toggle, collapsed: false }),
  );
  assert.match(expanded, /aria-expanded="true" aria-label="收起资产面板"/);
  findElement(
    Header(toggle),
    (element) => element.props["aria-label"] === "展开资产面板",
  )!.props.onClick();
  assert.equal(events.at(-1), "toggle");
});

test("asset footer retains import controls and archive loading, failure and retry feedback", async () => {
  let creating = false;
  const { default: Actions } = loadComponent<
    typeof import("../../src/components/assets/AssetActions.tsx")
  >(new URL("../../src/components/assets/AssetActions.tsx", import.meta.url), {
    useState: () => [
      creating,
      (value: boolean) => {
        creating = value;
      },
    ],
  });
  const events: string[] = [];
  const props = {
    showSubjectActions: false,
    busy: false,
    onCreate: () => events.push("create"),
    input: {
      current: { click: () => events.push("import") } as HTMLInputElement,
    },
    onImportFiles: async (files: FileList | null) => {
      events.push(files ? "files" : "cancel");
    },
    message: "保留反馈",
    archive: {
      loading: false,
      error: "素材库读取失败",
      retry: () => events.push("retry"),
      hasMore: false,
      loadMore: () => {},
      loadPreview: async () => null,
    },
  };
  const markup = renderToStaticMarkup(createElement(Actions, props));
  assert.doesNotMatch(markup, /asset-bottom-actions/);
  assert.match(markup, /tabindex="-1" type="file" multiple=""/);
  assert.match(
    markup,
    /accept="image\/png,image\/jpeg,image\/webp,image\/gif,\.json"/,
  );
  assert.match(markup, /class="asset-feedback" role="alert"/);
  assert.match(markup, /素材库读取失败/);
  assert.match(markup, /重新读取素材库/);
  assert.match(markup, /保留反馈/);
  const tree = Actions(props);
  findElement(
    tree,
    (element) => element.props.className === "ui-button",
  )!.props.onClick();
  await findElement(
    tree,
    (element) => element.props.type === "file",
  )!.props.onChange({ target: { files: null } });
  const subjectActions = Actions({ ...props, showSubjectActions: true });
  findElement(
    subjectActions,
    (element) => element.props.className === "kk-button kk-button--primary",
  )!.props.onClick();
  const creationDialog = findElement(
    Actions({ ...props, showSubjectActions: true }),
    (element) =>
      typeof element.props.onCreate === "function" &&
      typeof element.props.onClose === "function",
  );
  assert.ok(creationDialog, "主体创建按钮应打开实际编辑器");
  creationDialog.props.onCreate(asset);
  findElement(
    subjectActions,
    (element) => element.props["data-kk-action"] === "asset-import",
  )!.props.onClick();
  assert.deepEqual(events, ["retry", "cancel", "create", "import"]);
  const loading = renderToStaticMarkup(
    createElement(Actions, {
      ...props,
      showSubjectActions: true,
      busy: true,
      archive: { ...props.archive, loading: true, error: "" },
    }),
  );
  assert.match(loading, /asset-bottom-actions/);
  assert.match(loading, /disabled=""/);
  assert.match(loading, /正在导入/);
  assert.match(loading, /role="status"/);
  assert.match(loading, /正在读取本地素材库…/);
});
