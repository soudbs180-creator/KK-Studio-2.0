// 4D Semantic Contract Indexer & Context Pack Builder for KK Design.
// Dimensions: 1) feature, 2) module (MODULE.md + TS public exports), 3) pen (kk-design.pen nodes & component map), 4) rule/adr.
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

export const INDEX_CACHE_REL = ".tmp/kk-dev-index.json";

function readJsonSafe(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function readTextSafe(file) {
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
}

function extractTsPublicExports(root, modulePaths) {
  const symbols = [];
  for (const relDir of modulePaths ?? []) {
    const entryFile = path.join(root, relDir, "index.ts");
    if (!fs.existsSync(entryFile)) continue;
    const text = fs.readFileSync(entryFile, "utf8");
    const sf = ts.createSourceFile(
      entryFile,
      text,
      ts.ScriptTarget.Latest,
      true,
    );
    for (const stmt of sf.statements) {
      const raw = stmt.getText(sf).replace(/\s+/g, " ").trim();
      if (raw.startsWith("export ")) symbols.push(raw.slice(0, 180));
    }
  }
  return symbols.slice(0, 35);
}

function buildFeatureChunks(root) {
  const list = readJsonSafe(
    path.join(root, "docs/features/features.registry.json"),
    [],
  );
  return list.map((feat) => ({
    id: `feat:${feat.id}`,
    domain: "feature",
    key: feat.id,
    title: `${feat.id} · ${feat.title} [${feat.status}]`,
    file: feat.card ?? "docs/features/features.registry.json",
    summary: feat.summary ?? "",
    tags: [
      feat.id,
      feat.area ?? "",
      ...(feat.entryPoints ?? []),
      ...(feat.code ?? []),
    ],
    content: JSON.stringify(
      {
        id: feat.id,
        title: feat.title,
        status: feat.status,
        area: feat.area,
        summary: feat.summary,
        entryPoints: feat.entryPoints,
        code: feat.code,
        tests: feat.tests,
      },
      null,
      2,
    ),
  }));
}

function buildModuleChunks(root) {
  const cfg = readJsonSafe(path.join(root, "config/modules.json"), {
    modules: [],
  });
  return (cfg.modules ?? []).map((mod) => {
    const cardText = readTextSafe(path.join(root, mod.card ?? ""));
    const exportsList = extractTsPublicExports(root, mod.paths);
    return {
      id: `mod:${mod.id}`,
      domain: "module",
      key: mod.id,
      title: `Module ${mod.id} (${mod.kind})`,
      file: mod.card ?? "config/modules.json",
      summary: cardText.split(/\r?\n/).slice(0, 8).join(" ").slice(0, 200),
      tags: [
        mod.id,
        mod.kind,
        ...(mod.paths ?? []),
        ...(mod.featureIds ?? []),
        ...exportsList,
      ],
      content: `${cardText.trim()}\n\n## Public TS Exports\n${exportsList.join("\n") || "(see MODULE.md)"}`,
    };
  });
}

function buildPenChunks(root) {
  const penIdx = readJsonSafe(
    path.join(root, "design/pen-component-index.json"),
    {},
  );
  const compMap = readJsonSafe(
    path.join(root, "design/figma-component-map.json"),
    {},
  );
  const chunks = [];
  for (const item of compMap.components ?? []) {
    const penNode = item.pen?.nodeId ?? item.figma?.nodeId ?? "";
    chunks.push({
      id: `pen-map:${item.id}`,
      domain: "pen",
      key: item.id,
      title: `Pen Binding ${item.id} (${penNode}) [${item.status}]`,
      file: item.path ?? "design/figma-component-map.json",
      summary: `Pen ${item.pen?.page ?? ""}#${penNode} -> ${item.path} (tokens: ${(item.tokens ?? []).join(", ")})`,
      tags: [item.id, penNode, item.path ?? "", ...(item.tokens ?? [])],
      content: JSON.stringify(item, null, 2),
    });
  }
  for (const { feature, entries } of penIdx.featureAnchors ?? []) {
    const summary = entries.map(({ design }) => design).join("\n");
    chunks.push({
      id: `pen-00:${feature.toLowerCase()}`,
      domain: "pen",
      key: feature,
      title: `Pen 00/B2 ${feature}`,
      file: penIdx.source,
      summary: summary.slice(0, 200),
      tags: [
        feature,
        "00",
        "B2",
        ...entries.flatMap(({ row, nodes }) => [
          row,
          ...nodes.map(({ id }) => id),
        ]),
      ],
      content: summary,
    });
  }
  const byDomain = new Map();
  for (const c of penIdx.components ?? []) {
    if (c.layer === "Archive") continue;
    const grp = `${c.layer}/${c.domain}`;
    const arr = byDomain.get(grp) ?? [];
    arr.push(`${c.id}: ${c.name}`);
    byDomain.set(grp, arr);
  }
  for (const [grp, items] of byDomain) {
    chunks.push({
      id: `pen-lib:${grp.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      domain: "pen",
      key: grp,
      title: `Pen Master Group ${grp} (${items.length})`,
      file: "design/kk-design.pen",
      summary: items.slice(0, 5).join(" | ").slice(0, 200),
      tags: [grp, ...items],
      content: items.join("\n"),
    });
  }
  return chunks;
}

function buildRuleChunks(root) {
  const chunks = [];
  for (const rel of ["RULES.md", "AGENTS.md", "AI_RULES.md"]) {
    const lines = readTextSafe(path.join(root, rel)).split(/\r?\n/);
    for (const line of lines) {
      const m = /\[((?:RULE|R|D|C)-[A-Z0-9-]+)\]/.exec(line);
      if (!m) continue;
      const ruleId = m[1];
      chunks.push({
        id: `rule:${ruleId}`,
        domain: "rule",
        key: ruleId,
        title: `[${ruleId}] (${rel})`,
        file: rel,
        summary: line.replace(/^[-*\d.\s]+/, "").slice(0, 200),
        tags: [ruleId, rel],
        content: line,
      });
    }
  }
  const adrDir = path.join(root, "docs/architecture/adr");
  if (fs.existsSync(adrDir)) {
    for (const name of fs
      .readdirSync(adrDir)
      .filter((f) => /^ADR-\d+/.test(f))) {
      const rel = `docs/architecture/adr/${name}`;
      const text = readTextSafe(path.join(root, rel));
      const firstHeading =
        text.split(/\r?\n/).find((l) => l.startsWith("# ")) ?? name;
      chunks.push({
        id: `adr:${name.slice(0, 7)}`,
        domain: "rule",
        key: name.slice(0, 7),
        title: firstHeading.replace(/^#\s*/, ""),
        file: rel,
        summary: text.slice(0, 220).replace(/\s+/g, " "),
        tags: [name.slice(0, 7), name],
        content: text.slice(0, 2000),
      });
    }
  }
  return chunks;
}

export function buildDevIndex(root = process.cwd()) {
  const chunks = [
    ...buildFeatureChunks(root),
    ...buildModuleChunks(root),
    ...buildPenChunks(root),
    ...buildRuleChunks(root),
  ];
  const payload = {
    schema: "kk-design.dev-index/1",
    builtAt: new Date().toISOString(),
    chunkCount: chunks.length,
    chunks,
  };
  const outPath = path.join(root, INDEX_CACHE_REL);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), "utf8");
  return payload;
}

export function loadOrBuildDevIndex(root = process.cwd()) {
  const cacheFile = path.join(root, INDEX_CACHE_REL);
  if (fs.existsSync(cacheFile)) {
    const cacheTime = fs.statSync(cacheFile).mtimeMs;
    const penIndexTime =
      fs.statSync(path.join(root, "design/pen-component-index.json"), {
        throwIfNoEntry: false,
      })?.mtimeMs ?? 0;
    if (cacheTime >= penIndexTime && Date.now() - cacheTime < 5 * 60 * 1000)
      return readJsonSafe(cacheFile, null) ?? buildDevIndex(root);
  }
  return buildDevIndex(root);
}

function scoreChunk(chunk, terms) {
  const hayTitle = `${chunk.key} ${chunk.title}`.toLowerCase();
  const hayTags = (chunk.tags ?? []).join(" ").toLowerCase();
  const hayBody = `${chunk.summary} ${chunk.content}`.toLowerCase();
  let score = 0;
  for (const term of terms) {
    if (chunk.key.toLowerCase() === term) score += 40;
    if (hayTitle.includes(term)) score += 15;
    if (hayTags.includes(term)) score += 8;
    if (hayBody.includes(term)) score += 3;
  }
  return score;
}

export function searchDevChunks(root, query, domain = "all", limit = 8) {
  const index = loadOrBuildDevIndex(root);
  const terms = String(query ?? "")
    .toLowerCase()
    .split(/[\s,;/|]+/)
    .filter(Boolean);
  if (terms.length === 0) return [];
  return index.chunks
    .filter((c) => domain === "all" || c.domain === domain)
    .map((chunk) => ({ chunk, score: scoreChunk(chunk, terms) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ chunk, score }) => ({
      id: chunk.id,
      domain: chunk.domain,
      title: chunk.title,
      file: chunk.file,
      score,
      summary: chunk.summary,
    }));
}

export function expandDevChunk(root, chunkId) {
  const index = loadOrBuildDevIndex(root);
  return (
    index.chunks.find((c) => c.id === chunkId || c.key === chunkId) ?? null
  );
}

export function buildContextPack(root, target) {
  const features = searchDevChunks(root, target, "feature", 3).map((r) =>
    expandDevChunk(root, r.id),
  );
  const modules = searchDevChunks(root, target, "module", 2).map((r) =>
    expandDevChunk(root, r.id),
  );
  const penNodes = searchDevChunks(root, target, "pen", 4);
  const rules = searchDevChunks(root, target, "rule", 4);
  return {
    target,
    canonicalPen: "design/kk-design.pen",
    features: features.filter(Boolean).map((f) => JSON.parse(f.content)),
    modules: modules.filter(Boolean).map((m) => ({
      id: m.key,
      cardFile: m.file,
      cardAndExports: m.content,
    })),
    penBindings: penNodes,
    relevantRules: rules,
  };
}
