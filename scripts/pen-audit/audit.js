const PAGE_BOARDS = ["board_04_pages", "fe1ew"];
const NAME_RE =
  /^(Token|Icon|Vendor|Brand|Atom|Block|Shell|Page|Archive) \/ \S/;
const LIB_RE = /^(Icon|Vendor|Brand) \//;
const comps = Get((n) =>
  n.reusable ? { id: n.id, name: n.name || "" } : undefined,
);
const used = new Set();
Get((n) => {
  if (n.type === "ref") used.add(n.ref);
});
const inArchive = new Set();
const archive = Get((n) =>
  n.name === "99 · 归档组件（未引用）" ? n.id : undefined,
)[0];
if (archive)
  Get(archive, (n) => {
    if (n.reusable) inArchive.add(n.id);
  });
const active = comps.filter((c) => !inArchive.has(c.id));
const byName = {};
for (const c of active) byName[c.name] = (byName[c.name] || 0) + 1;
const prefixes = new Set(
  active.map((c) => (c.name.split("/")[0] || "").trim()),
);
let pageNodes = 0,
  pageRefs = 0,
  pageComps = 0,
  clipped = 0;
for (const b of PAGE_BOARDS)
  Get(b, (n, c) => {
    if (n.enabled === false) {
      c.skipChildren();
      return;
    }
    pageNodes++;
    if (n.type === "ref") {
      pageRefs++;
      c.skipChildren();
    }
    if (n.reusable) pageComps++;
    if (c.problems === "fully clipped") clipped++;
  });
const brandKeep = new Set();
Get("z3Eu0", (n, c) => {
  if (c.depth >= 1) {
    let p = c;
    while (p && p.depth > 1) p = p.parentCtx;
    if (p && /^[AB] · /.test(p.node.name || "")) brandKeep.add(n.id);
  }
});
let rawFont = 0,
  rawFamily = 0,
  rawRadius = 0,
  rawHex = 0;
Get((n, c) => {
  if (inArchive.has(n.id) || n.id === archive) {
    c.skipChildren();
    return;
  }
  if (n.type === "text") {
    if (typeof n.fontSize === "number") rawFont++;
    if (n.fontFamily && !String(n.fontFamily).startsWith("$")) rawFamily++;
  }
  if (typeof n.cornerRadius === "number" && n.cornerRadius > 0) rawRadius++;
  if (
    !brandKeep.has(n.id) &&
    typeof n.fill === "string" &&
    n.fill.startsWith("#") &&
    !/^#0{6}00$/i.test(n.fill)
  )
    rawHex++;
});
const themes = Object.keys(GetVariables().themes || {});
Print(
  JSON.stringify({
    components: active.length,
    archived: inArchive.size,
    unusedActive: active.filter((c) => !used.has(c.id) && !LIB_RE.test(c.name))
      .length,
    duplicateNames: Object.values(byName).filter((v) => v > 1).length,
    prefixCount: prefixes.size,
    offConventionNames: active.filter((c) => !NAME_RE.test(c.name)).length,
    pageBoardComponents: pageComps,
    pageClippedVisible: clipped,
    rawFontSize: rawFont,
    rawFontFamily: rawFamily,
    rawRadius: rawRadius,
    rawHexNonBrand: rawHex,
    themeAxes: themes.length,
  }),
);
