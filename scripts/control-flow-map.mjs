/**
 * Sync the auto progress block inside docs/architecture/KK-CONTROL-FLOW-MAP.md
 * from docs/features/features.registry.json. Used by features:check / features:write.
 */

export const CONTROL_FLOW_MAP_PATH = "docs/architecture/KK-CONTROL-FLOW-MAP.md";

const START = "<!-- CONTROL-FLOW-PROGRESS:START -->";
const END = "<!-- CONTROL-FLOW-PROGRESS:END -->";

const statusLabels = {
  REAL: "完整/已通",
  PARTIAL: "进行中",
  PROTOTYPE: "原型/勿当真",
  PLANNED: "仅计划",
};

const statusOrder = ["REAL", "PARTIAL", "PROTOTYPE", "PLANNED"];

function cell(value) {
  return String(value ?? "")
    .replaceAll("|", "\\|")
    .replaceAll("\n", " ");
}

export function renderControlFlowProgress(features) {
  const counts = Object.fromEntries(statusOrder.map((s) => [s, 0]));
  for (const feature of features) {
    if (counts[feature.status] !== undefined) counts[feature.status] += 1;
  }
  const stamp = new Date().toISOString().slice(0, 10);
  const lines = [
    START,
    "",
    `> 本块由 \`npm run features:write\` 从 \`docs/features/features.registry.json\` 自动刷新（${stamp}）。手改会被门禁打回。`,
    "",
    "## 当前进度快照（打开本文件先看这里）",
    "",
    `| 状态 | 含义 | 数量 |`,
    `| --- | --- | ---: |`,
    ...statusOrder.map(
      (status) =>
        `| ${status} | ${statusLabels[status]} | ${counts[status] ?? 0} |`,
    ),
    `| **合计** | | **${features.length}** |`,
    "",
    "### 全量 FEAT 一览",
    "",
    "| ID | 功能 | 状态 | 区域 |",
    "| --- | --- | --- | --- |",
  ];
  const sorted = [...features].sort((a, b) => a.id.localeCompare(b.id));
  for (const feature of sorted) {
    lines.push(
      `| ${feature.id} | ${cell(feature.title)} | ${feature.status}（${statusLabels[feature.status] ?? feature.status}） | ${cell(feature.area)} |`,
    );
  }
  lines.push("", END);
  return `${lines.join("\n")}\n`;
}

export function validateControlFlowMap(features, source, mapPath) {
  const issues = [];
  if (
    typeof source !== "string" ||
    !source.includes(START) ||
    !source.includes(END)
  ) {
    issues.push(
      `${mapPath}: missing ${START} … ${END} progress block; restore from template or run features:write after fixing markers`,
    );
    return issues;
  }
  const expected = renderControlFlowProgress(features);
  const start = source.indexOf(START);
  const end = source.indexOf(END);
  if (end < start) {
    issues.push(`${mapPath}: progress markers out of order`);
    return issues;
  }
  const current = `${source.slice(start, end + END.length)}\n`;
  // Compare without the date line so same-day drift of clock doesn't matter—
  // instead compare table body by stripping the stamp line.
  const normalize = (block) =>
    block
      .replaceAll("\r\n", "\n")
      .split("\n")
      .filter((line) => !line.includes("自动刷新（"))
      .join("\n");
  if (normalize(current) !== normalize(expected)) {
    issues.push(
      `Stale control-flow progress in ${mapPath}: run npm run features:write`,
    );
  }

  const bodyForIds = source.replaceAll("\r\n", "\n");
  for (const feature of features) {
    if (!bodyForIds.includes(feature.id)) {
      issues.push(
        `${mapPath}: ${feature.id} missing from control-flow map (add to Mermaid or 旁路表)`,
      );
    }
  }
  return issues;
}

export function applyControlFlowProgress(features, source) {
  const block = renderControlFlowProgress(features).replace(/\n$/, "");
  const start = source.indexOf(START);
  const end = source.indexOf(END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(
      `${CONTROL_FLOW_MAP_PATH}: cannot find progress markers ${START} … ${END}`,
    );
  }
  return `${source.slice(0, start)}${block}\n${source.slice(end + END.length)}`;
}
