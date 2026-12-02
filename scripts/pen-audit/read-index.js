const boardIds = [
  "pwULo",
  "U2WTOM",
  "z3Eu0",
  "board_03_components",
  "board_04_pages",
  "fe1ew",
];
const namespaces = [
  "Brand",
  "Vendor",
  "Icon",
  "Atom",
  "Block",
  "Shell",
  "Page",
  "Archive",
];
const boards = boardIds.map((id) => ({ id, name: Get(id, { depth: 0 }).name }));
const components = [];
const placement = new Map();
for (const [boardNumber, { id: boardId }] of boards.entries()) {
  const board = String(boardNumber).padStart(2, "0");
  Get(boardId, (node, ctx) => {
    placement.set(node.id, board);
    if (node.id === "vPNlB") {
      ctx.skipChildren();
      return;
    }
    if (node.type === "ref") ctx.skipChildren();
    if (!node.reusable) return;
    const [layer, domain, ...name] = (node.name || "").split(" / ");
    if (namespaces.includes(layer) && domain) {
      components.push({
        id: node.id,
        layer,
        domain,
        name: name.join(" / ") || domain,
        fullName: node.name,
      });
    }
  });
}

const byFeature = new Map();
Get("XK2Ha", (node) => {
  if (
    node.type !== "text" ||
    !/^(03 母版|04 页面|05 UI交互)/.test(node.content || "")
  )
    return;
  const key = node.name.split(" / ")[0];
  const feature = /^\d{3}$/.test(key) ? `FEAT-${key}` : key;
  const entries = byFeature.get(feature) || [];
  const nodeIds = [
    ...node.content.matchAll(/\[([\w-]+(?: \/ [\w-]+)*)\]/g),
  ].flatMap((match) => match[1].split(" / "));
  const nodes = nodeIds.map((id) => {
    const board = placement.get(id);
    if (!board)
      throw new Error(`Unresolved 00 anchor ${feature}/${node.id}: ${id}`);
    return { id, board };
  });
  entries.push({ row: node.id, design: node.content, nodes });
  byFeature.set(feature, entries);
});

Print(
  JSON.stringify({
    schema: "kk-studio.pen-component-index/1",
    source: "design/kk-design.pen",
    namespaces,
    boards,
    uiComponentCount: components.filter(({ layer }) =>
      ["Atom", "Block", "Shell", "Page"].includes(layer),
    ).length,
    componentCount: components.length,
    components,
    featureAnchors: [...byFeature].map(([feature, entries]) => ({
      feature,
      entries,
    })),
  }),
);
