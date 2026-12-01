// Pen single-source governance, rolling backup, and tokens.css parity check.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import postcss from "postcss";

export const CANONICAL_PEN = "design/kk-design.pen";
export const TOKENS_CSS = "src/styles/tokens.css";
export const EXPECTED_BOARDS = Object.freeze([
  "pwULo",
  "U2WTOM",
  "z3Eu0",
  "board_03_components",
  "board_04_pages",
  "fe1ew",
]);

const SKIP_DIRS = new Set([
  ".git",
  ".tmp",
  ".worktrees",
  "node_modules",
  "dist",
  "target",
  "test-results",
  "user-data",
]);

/** Canonical mapping from kk-design.pen variables to tokens.css variables. */
export const PEN_TO_CSS_MAP = Object.freeze([
  { pen: "kk-bg", css: "--kk-bg-app", kind: "color" },
  { pen: "kk-surface", css: "--kk-bg-surface", kind: "color" },
  { pen: "kk-raised", css: "--kk-bg-elevated", kind: "color" },
  { pen: "kk-card", css: "--kk-bg-card", kind: "color" },
  { pen: "kk-input", css: "--kk-bg-input", kind: "color" },
  { pen: "kk-selected", css: "--kk-neutral-selected", kind: "color" },
  { pen: "kk-soft", css: "--kk-bg-soft", kind: "color" },
  { pen: "kk-text", css: "--kk-text-primary", kind: "color" },
  { pen: "kk-muted", css: "--kk-text-secondary", kind: "color" },
  { pen: "kk-tertiary", css: "--kk-text-tertiary", kind: "color" },
  { pen: "kk-line", css: "--kk-border-default", kind: "color" },
  { pen: "kk-control-line", css: "--kk-border-control", kind: "color" },
  { pen: "kk-divider", css: "--kk-border-subtle", kind: "color" },
  { pen: "kk-button", css: "--kk-button-primary-bg", kind: "color" },
  { pen: "kk-button-hover", css: "--kk-button-primary-hover", kind: "color" },
  { pen: "kk-on-button", css: "--kk-button-primary-text", kind: "color" },
  { pen: "kk-focus", css: "--kk-focus-ring", kind: "color" },
  { pen: "kk-warning", css: "--kk-warning", kind: "color" },
  { pen: "kk-warning-bg", css: "--kk-warning-bg", kind: "color" },
  { pen: "kk-success", css: "--kk-success", kind: "color" },
  { pen: "kk-danger-bg", css: "--kk-danger", kind: "color" },
  { pen: "kk-error", css: "--kk-text-danger", kind: "color" },
  { pen: "kk-disabled", css: "--kk-text-disabled", kind: "color" },
  { pen: "kk-control-bg", css: "--kk-control-bg", kind: "color" },
  { pen: "kk-accent", css: "--kk-text-accent", kind: "color" },
  { pen: "kk-space-1", css: "--kk-space-1", kind: "px" },
  { pen: "kk-space-3", css: "--kk-space-3", kind: "px" },
  { pen: "kk-space-4", css: "--kk-space-4", kind: "px" },
  { pen: "kk-space-5", css: "--kk-space-5", kind: "px" },
  { pen: "kk-space-6", css: "--kk-space-6", kind: "px" },
  { pen: "kk-micro-size", css: "--kk-font-micro", kind: "px" },
  { pen: "kk-help-size", css: "--kk-font-caption", kind: "px" },
  { pen: "kk-subbody-size", css: "--kk-font-subbody", kind: "px" },
  { pen: "kk-label-size", css: "--kk-font-field-label", kind: "px" },
  { pen: "kk-body-size", css: "--kk-font-body", kind: "px" },
  { pen: "kk-dialog-title-size", css: "--kk-font-title", kind: "px" },
  { pen: "kk-page-title-size", css: "--kk-font-page-title", kind: "px" },
  { pen: "kk-display-size", css: "--kk-font-display", kind: "px" },
  { pen: "kk-radius-xs", css: "--kk-radius-xs", kind: "px" },
  { pen: "kk-radius-sm", css: "--kk-radius-sm", kind: "px" },
  { pen: "kk-segment-radius", css: "--kk-radius-segment", kind: "px" },
  { pen: "kk-control-radius", css: "--kk-radius-control", kind: "px" },
  { pen: "kk-canvas-hud-radius", css: "--kk-radius-combo", kind: "px" },
  { pen: "kk-radius-menu", css: "--kk-radius-menu", kind: "px" },
  { pen: "kk-radius-lg", css: "--kk-radius-lg", kind: "px" },
  { pen: "kk-radius-panel", css: "--kk-radius-panel", kind: "px" },
  { pen: "kk-radius-full", css: "--kk-radius-full", kind: "px" },
  { pen: "kk-desktop-button-height", css: "--kk-control-h-md", kind: "px" },
  { pen: "kk-field-height", css: "--kk-control-h-lg", kind: "px" },
  { pen: "kk-touch-height", css: "--kk-control-h-xl", kind: "px" },
]);

export function findPenFiles(root) {
  const found = [];
  const stack = [root];
  while (stack.length > 0) {
    const dir = stack.pop();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) stack.push(path.join(dir, entry.name));
        continue;
      }
      if (entry.name.toLowerCase().endsWith(".pen")) {
        found.push(
          path.relative(root, path.join(dir, entry.name)).replaceAll("\\", "/"),
        );
      }
    }
  }
  return found.sort();
}

function readPenModeValue(entry, mode) {
  if (!entry) return undefined;
  const raw = entry.value;
  if (!Array.isArray(raw)) return raw;
  const matched = raw.find((item) => item?.theme?.mode === mode);
  return matched ? matched.value : undefined;
}

function parseCssThemeValues(cssText) {
  const dark = new Map();
  const light = new Map();
  postcss.parse(cssText).walkRules((rule) => {
    const sel = rule.selector.trim();
    const isRoot = sel === ":root" && rule.parent?.type === "root";
    const isLight =
      sel === '[data-theme="light"]' && rule.parent?.type === "root";
    if (!isRoot && !isLight) return;
    const target = isRoot ? dark : light;
    for (const node of rule.nodes ?? []) {
      if (node.type === "decl" && node.prop.startsWith("--")) {
        target.set(node.prop, node.value.trim().toLowerCase());
      }
    }
  });
  return { dark, light };
}

function checkVariableEntry(item, variables, scopes) {
  const issues = [];
  const entry = variables[item.pen];
  if (!entry) {
    issues.push(`Pen variable missing in ${CANONICAL_PEN}: ${item.pen}`);
    return issues;
  }
  if (item.kind === "px") {
    const expected = `${Number(entry.value)}px`;
    const actual = scopes.dark.get(item.css);
    if (actual !== expected) {
      issues.push(
        `Pen/CSS mismatch for ${item.pen} -> ${item.css}: pen=${expected}, css=${actual}`,
      );
    }
    return issues;
  }
  for (const mode of ["dark", "light"]) {
    const penVal = String(readPenModeValue(entry, mode) ?? "")
      .trim()
      .toLowerCase();
    const cssVal =
      mode === "dark"
        ? scopes.dark.get(item.css)
        : (scopes.light.get(item.css) ?? scopes.dark.get(item.css));
    if (penVal && penVal !== cssVal) {
      issues.push(
        `Pen/CSS ${mode} mismatch for ${item.pen} -> ${item.css}: pen=${penVal}, css=${cssVal}`,
      );
    }
  }
  return issues;
}

export function checkPenGovernance(root = process.cwd()) {
  const issues = [];
  const penFiles = findPenFiles(root);
  if (penFiles.length !== 1 || penFiles[0] !== CANONICAL_PEN) {
    issues.push(
      `Single-Pen violation: expected only [${CANONICAL_PEN}], found [${penFiles.join(", ")}]`,
    );
    return { ok: false, issues };
  }
  const penBytes = fs.readFileSync(path.join(root, CANONICAL_PEN));
  const penDoc = JSON.parse(penBytes.toString("utf8"));
  const boardIds = (penDoc.children ?? [])
    .flatMap((node) => (node.type === "page" ? (node.children ?? []) : [node]))
    .map((board) => board.id);
  for (const expected of EXPECTED_BOARDS) {
    if (!boardIds.includes(expected)) {
      issues.push(
        `${CANONICAL_PEN}: missing required top-level board ${expected}`,
      );
    }
  }
  const indexPath = path.join(root, "design/pen-component-index.json");
  if (fs.existsSync(indexPath)) {
    const index = JSON.parse(fs.readFileSync(indexPath, "utf8"));
    const sourceHash = crypto
      .createHash("sha256")
      .update(penBytes)
      .digest("hex");
    if (index.featureAnchors && index.sourceSha256 !== sourceHash) {
      issues.push(
        "Pen 00 index is stale. Save Pencil and export the index for this source revision.",
      );
    }
  }
  const cssText = fs.readFileSync(path.join(root, TOKENS_CSS), "utf8");
  const scopes = parseCssThemeValues(cssText);
  const variables = penDoc.variables ?? {};
  for (const item of PEN_TO_CSS_MAP) {
    issues.push(...checkVariableEntry(item, variables, scopes));
  }
  return {
    ok: issues.length === 0,
    issues,
    variableCount: Object.keys(variables).length,
  };
}

export function backupPenFile(root = process.cwd(), maxKeep = 10) {
  const src = path.join(root, CANONICAL_PEN);
  const bytes = fs.readFileSync(src);
  JSON.parse(bytes.toString("utf8"));
  const sha = crypto
    .createHash("sha256")
    .update(bytes)
    .digest("hex")
    .slice(0, 12);
  const dir = path.join(root, ".tmp", "pen-backups");
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date()
    .toISOString()
    .replaceAll(":", "-")
    .replace(/\..+$/, "");
  const dest = path.join(dir, `kk-design-${stamp}-${sha}.pen`);
  fs.writeFileSync(dest, bytes);
  const backups = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".pen"))
    .sort();
  while (backups.length > maxKeep) {
    fs.rmSync(path.join(dir, backups.shift()), { force: true });
  }
  return { dest: path.relative(root, dest).replaceAll("\\", "/"), sha };
}

const INDEX_NAMESPACES = Object.freeze([
  "Brand",
  "Vendor",
  "Icon",
  "Atom",
  "Block",
  "Shell",
  "Page",
  "Archive",
]);
const UI_INDEX_LAYERS = new Set(["Atom", "Block", "Shell", "Page"]);

function findPenNodeById(node, targetId) {
  if (!node || typeof node !== "object") return null;
  if (node.id === targetId) return node;
  for (const child of node.children ?? []) {
    const found = findPenNodeById(child, targetId);
    if (found) return found;
  }
  return null;
}

function collectBoardComponents(node, boardCode, placement, components) {
  if (!node || typeof node !== "object") return;
  if (node.id) placement.set(node.id, boardCode);
  if (node.id === "vPNlB") return;
  if (node.reusable) {
    const [layer, domain, ...rest] = (node.name || "").split(" / ");
    if (INDEX_NAMESPACES.includes(layer) && domain) {
      components.push({
        id: node.id,
        layer,
        domain,
        name: rest.join(" / ") || domain,
        fullName: node.name,
      });
    }
  }
  if (node.type === "ref") return;
  for (const child of node.children ?? []) {
    collectBoardComponents(child, boardCode, placement, components);
  }
}

function collectFeatureAnchors(anchorRoot, placement) {
  const byFeature = new Map();
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (
      node.type === "text" &&
      /^(03 母版|04 页面|05 UI交互)/.test(node.content || "")
    ) {
      const key = (node.name || "").split(" / ")[0];
      const feature = /^\d{3}$/.test(key) ? `FEAT-${key}` : key;
      const entries = byFeature.get(feature) ?? [];
      const nodeIds = [
        ...node.content.matchAll(/\[([\w-]+(?: \/ [\w-]+)*)\]/g),
      ].flatMap((match) => match[1].split(" / "));
      const nodes = nodeIds.map((id) => {
        const board = placement.get(id);
        if (!board) {
          throw new Error(`Unresolved 00 anchor ${feature}/${node.id}: ${id}`);
        }
        return { id, board };
      });
      entries.push({ row: node.id, design: node.content, nodes });
      byFeature.set(feature, entries);
    }
    for (const child of node.children ?? []) visit(child);
  };
  visit(anchorRoot);
  return [...byFeature].map(([feature, entries]) => ({ feature, entries }));
}

export function buildPenComponentIndex(root = process.cwd()) {
  const penBytes = fs.readFileSync(path.join(root, CANONICAL_PEN));
  const penDoc = JSON.parse(penBytes.toString("utf8"));
  const sourceSha256 = crypto
    .createHash("sha256")
    .update(penBytes)
    .digest("hex");
  const boards = EXPECTED_BOARDS.map((id) => {
    const board = findPenNodeById(penDoc, id);
    if (!board) throw new Error(`${CANONICAL_PEN}: missing board ${id}`);
    return board;
  });
  const components = [];
  const placement = new Map();
  boards.forEach((board, idx) => {
    collectBoardComponents(
      board,
      String(idx).padStart(2, "0"),
      placement,
      components,
    );
  });
  const anchorRoot = findPenNodeById(penDoc, "XK2Ha");
  if (!anchorRoot) {
    throw new Error(`${CANONICAL_PEN}: missing 00 anchor table XK2Ha`);
  }
  const featureAnchors = collectFeatureAnchors(anchorRoot, placement);
  return {
    schema: "kk-studio.pen-component-index/1",
    source: CANONICAL_PEN,
    sourceSha256,
    updatedAt: new Date().toISOString().slice(0, 10),
    namespaces: [...INDEX_NAMESPACES],
    boards: boards.map(({ id, name }) => ({ id, name })),
    uiComponentCount: components.filter((c) => UI_INDEX_LAYERS.has(c.layer))
      .length,
    componentCount: components.length,
    components,
    featureAnchors,
  };
}

export function writePenComponentIndex(root = process.cwd()) {
  const index = buildPenComponentIndex(root);
  const outPath = path.join(root, "design/pen-component-index.json");
  fs.writeFileSync(outPath, `${JSON.stringify(index, null, 2)}\n`);
  return index;
}

export function main(argv = process.argv.slice(2), root = process.cwd()) {
  const cmd = argv[0] ?? "check";
  if (cmd === "backup") {
    const res = backupPenFile(root);
    console.log(`Pen backup saved: ${res.dest} (${res.sha})`);
    return 0;
  }
  if (cmd === "index") {
    const index = writePenComponentIndex(root);
    console.log(
      `Pen index synced: ${index.componentCount} components, ${index.featureAnchors.length} feature anchors (${index.sourceSha256.slice(0, 12)}).`,
    );
    return 0;
  }
  const res = checkPenGovernance(root);
  if (!res.ok) {
    res.issues.forEach((issue) => console.error(`[pen:check] ${issue}`));
    return 1;
  }
  console.log(
    `Pen governance: ${CANONICAL_PEN} verified (${res.variableCount} variables, ${PEN_TO_CSS_MAP.length} CSS bindings in sync).`,
  );
  return 0;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exitCode = main();
}
