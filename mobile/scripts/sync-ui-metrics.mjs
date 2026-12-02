import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const tokens = await readFile(
  new URL("../../src/styles/tokens.css", import.meta.url),
  "utf8",
);
const controls = await readFile(
  new URL("../../src/styles/ui-governance.css", import.meta.url),
  "utf8",
);
function metric(name) {
  const value = tokens.match(
    new RegExp("--kk-" + name + ": ([\\d.]+)(?:px)?;"),
  )?.[1];
  assert.ok(value, "Missing numeric UI token: " + name);
  return Number(value);
}

const iconStrokes = {};
for (const match of controls.matchAll(
  /\.kk-icon-slot\[data-size="[^"]+"\] \{([^}]+)\}/g,
)) {
  const size = match[1].match(/var\(--kk-(icon-glyph-[\w-]+)\)/)?.[1];
  assert.ok(size, "An icon size tier has no glyph token");
  const stroke = match[1].match(/var\(--kk-(icon-stroke-[\w-]+)\)/)?.[1];
  iconStrokes[metric(size)] = metric(stroke ?? "icon-stroke-standalone");
}
assert.equal(Object.keys(iconStrokes).length, 10, "Pen 02 glyph tiers");

function textRole(size, height, weight) {
  return {
    fontSize: metric(size),
    lineHeight: metric(height),
    fontWeight: metric("font-weight-" + weight),
  };
}
const typography = {
  body: textRole("font-body", "line-body", "body"),
  supporting: textRole("font-field-label", "line-field-label", "caption"),
  caption: textRole("font-caption", "line-caption", "caption"),
  title: textRole("font-title", "line-title", "title"),
  pageTitle: textRole("font-page-title", "line-page-title", "title"),
  hero: textRole("font-display", "line-display", "display"),
  action: textRole("control-font-lg", "line-body", "body-strong"),
};
async function loadIconArtwork() {
  const require = createRequire(new URL("../../package.json", import.meta.url));
  const { createElement } = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const lucide = require("lucide-react");
  const names = {
    microphone: lucide.Mic,
    extensions: lucide.Puzzle,
    menu: lucide.PanelLeft,
    plus: lucide.Plus,
    newChat: lucide.MessageSquarePlus,
    back: lucide.ArrowLeft,
    chevron: lucide.ChevronDown,
    close: lucide.X,
    send: lucide.ArrowUp,
    pause: lucide.Pause,
    image: lucide.Image,
    layoutGrid: lucide.LayoutGrid,
    user: lucide.UserRound,
    folder: lucide.Folder,
    search: lucide.Search,
    sliders: lucide.SlidersHorizontal,
    sparkles: lucide.Sparkles,
    clock: lucide.Clock,
    copy: lucide.Copy,
    share: lucide.Upload,
    check: lucide.Check,
    more: lucide.Ellipsis,
  };
  const icons = Object.fromEntries(
    Object.entries(names).map(([name, Icon]) => {
      const shape = renderToStaticMarkup(createElement(Icon)).match(
        /^<svg[^>]*>([\s\S]+)<\/svg>$/,
      )?.[1];
      assert.ok(shape, "Missing Lucide artwork for " + name);
      // The native workbench icon includes the original rail hatching.
      const rail =
        name === "menu" ? '<path d="m5 9 2-2m-2 7 2-2m-2 7 2-2"/>' : "";
      return [name, '<svg viewBox="0 0 24 24">' + shape + rail + "</svg>"];
    }),
  );

  const license = await readFile(
    require
      .resolve("lucide-react/package.json")
      .replace(/package\.json$/, "LICENSE"),
    "utf8",
  );
  return { icons, license };
}

const file = new URL("../src/ui/uiMetrics.generated.json", import.meta.url);
if (process.argv.includes("--check")) {
  const saved = JSON.parse(await readFile(file, "utf8"));
  assert.deepEqual(
    { iconStrokes: saved.iconStrokes, typography: saved.typography },
    { iconStrokes, typography },
    "Native UI metrics drifted. Run mobile/scripts/sync-ui-metrics.mjs.",
  );
} else {
  const artwork = await loadIconArtwork();
  const data = { iconStrokes, typography, ...artwork };
  await writeFile(file, JSON.stringify(data, null, 2) + "\n");
}
