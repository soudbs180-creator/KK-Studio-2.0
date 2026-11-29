import { IMAGE_COMPARE_NODE } from "../../domain/canvasItems.ts";
import type { CreationProject } from "../../domain/creationTypes";
import { cardLayout } from "../../domain/canvasGraph.ts";
import { enclosingRect } from "../../domain/canvasViewport.ts";

export function minimaxExchangePayload(p: CreationProject) {
  if (
    p.items.some((item) => item.plugin?.type === IMAGE_COMPARE_NODE) ||
    p.canvas.edges.some((edge) => edge.compareInput !== undefined)
  ) {
    throw new Error(
      "MiniMax 原工程无法保存图片对比节点的 A/B 输入，请保存 KK 项目包。",
    );
  }
  return projectExchangePayload(p);
}

function projectExchangePayload(p: CreationProject) {
  const layouts = new Map(
    p.importedGroupLayouts?.map((group) => [group.id, group]),
  );
  const nodes = p.items.map((item) => {
    const parentId =
      p.canvas.groups?.find((group) => group.itemIds.includes(item.id))?.id ??
      null;
    const origin = parentId ? layouts.get(parentId)?.canvasOrigin : undefined;
    return {
      id: item.id,
      kind: item.kind,
      name: item.title,
      prompt: item.prompt ?? null,
      text: item.result?.text ?? null,
      size:
        item.canvasPresentation?.width && item.canvasPresentation?.height
          ? {
              width: item.canvasPresentation.width,
              height: item.canvasPresentation.height,
            }
          : null,
      hidden: item.canvasPresentation?.hidden ?? false,
      parentId,
      assetId: item.assetId ?? null,
      x: (p.canvas.positions[item.id]?.x ?? 0) - (origin?.x ?? 0),
      y: (p.canvas.positions[item.id]?.y ?? 0) - (origin?.y ?? 0),
    };
  });
  return {
    name: p.name,
    exportedAt: new Date().toISOString(),
    nodes: [
      ...nodes,
      ...(p.canvas.groups ?? []).map((group) => {
        const layout = layouts.get(group.id);
        return {
          id: group.id,
          kind: "group",
          name:
            layout &&
            group.name === (layout.name.trim().slice(0, 120) || "分组")
              ? layout.name
              : group.name,
          x: layout?.position?.x ?? 0,
          y: layout?.position?.y ?? 0,
          size: layout?.size,
          parentId: layout?.parentId,
          hidden: layout?.hidden ?? false,
          zIndex: layout?.zIndex,
          collapsed: group.collapsed ?? layout?.collapsed,
          backgroundColor: layout?.backgroundColor,
        };
      }),
    ],
    edges: p.canvas.edges.map(({ id, source, target }) => ({
      id,
      source,
      target,
    })),
  };
}

export type MiniMaxTargetVersion = "4.0.16.169" | "4.0.15";
export type MiniMaxBlocker = { id: string | null; message: string };

/** Unlike source writeback, the exchange ZIP supports only a small editable subset. */
export function prepareMiniMaxZip(p: CreationProject) {
  const exchange = projectExchangePayload(p);
  const layouts = new Map(
    p.importedGroupLayouts?.map((group) => [group.id, group]),
  );
  const groupByItem = new Map<string, string>();
  const blockers: MiniMaxBlocker[] = [];
  const imported = Boolean(p.importedWorkspaceId || p.id.startsWith("mm-"));

  for (const item of p.items) {
    if (
      item.plugin ||
      item.blueprint ||
      item.comfyWorkflow ||
      item.layeredImage ||
      item.imageEditDraft ||
      item.imageEditContext ||
      item.canvasPresentation?.locked ||
      (item.canvasPresentation?.color &&
        item.canvasPresentation.color !== "default")
    ) {
      blockers.push({
        id: item.id,
        message: `「${item.title}」包含专用对象或编辑状态，请保存 KK 项目包。`,
      });
    } else if (item.kind !== "image" && item.kind !== "text") {
      blockers.push({
        id: item.id,
        message: `「${item.title}」的对象类型暂不支持可编辑交换。`,
      });
    } else if (
      item.kind === "text" &&
      imported &&
      item.result?.source === "local" &&
      item.result.id === item.id &&
      item.description.trim()
    ) {
      blockers.push({
        id: item.id,
        message: `「${item.title}」缺少可确认的文字原件。`,
      });
    } else if (item.kind === "text" && !item.result?.text?.trim()) {
      blockers.push({
        id: item.id,
        message: `「${item.title}」没有可导出的 Markdown 正文。`,
      });
    }
  }

  const graph = new Map(exchange.nodes.map((node) => [node.id, node]));
  for (const item of p.items) {
    const node = graph.get(item.id);
    if (node && !node.size) {
      const { width, height } = cardLayout(item);
      node.size = { width, height };
    }
  }
  for (const group of p.canvas.groups ?? []) {
    const node = graph.get(group.id);
    if (!node) continue;
    if (layouts.get(group.id)?.parentId) {
      blockers.push({
        id: group.id,
        message: `「${group.name}」包含嵌套分组。`,
      });
    }
    const rects = [];
    for (const id of group.itemIds) {
      const child = graph.get(id);
      const point = p.canvas.positions[id];
      if (
        !child?.size ||
        child.kind === "group" ||
        !point ||
        groupByItem.has(id)
      ) {
        blockers.push({
          id: group.id,
          message: `「${group.name}」包含缺失或重复分组的对象。`,
        });
        continue;
      }
      groupByItem.set(id, group.id);
      rects.push({ ...point, ...child.size });
    }
    const children = enclosingRect(rects);
    if (!children) continue;
    const frame = node.size ? { x: node.x, y: node.y, ...node.size } : null;
    if (
      frame &&
      children.x >= frame.x &&
      children.y >= frame.y &&
      children.x + children.width <= frame.x + frame.width &&
      children.y + children.height <= frame.y + frame.height
    )
      continue;
    const bounds = frame ? enclosingRect([frame, children]) : children;
    if (bounds) {
      node.x = bounds.x;
      node.y = bounds.y;
      node.size = { width: bounds.width, height: bounds.height };
    }
  }
  for (const item of p.items) {
    const node = graph.get(item.id);
    const point = p.canvas.positions[item.id];
    if (!node || !point) {
      blockers.push({
        id: item.id,
        message: `「${item.title}」缺少画布坐标。`,
      });
      continue;
    }
    const group = groupByItem.get(item.id);
    const parent = group ? graph.get(group) : undefined;
    node.x = point.x - (parent?.x ?? 0);
    node.y = point.y - (parent?.y ?? 0);
  }
  // MiniMax import retains frame ranks and item order. Reserve frame slots
  // before filling the gaps with items so an exported stack can round-trip.
  const slots = new Map<number, number>();
  const reserved = new Set<number>();
  exchange.nodes.forEach((node, index) => {
    if (
      "zIndex" in node &&
      typeof node.zIndex === "number" &&
      Number.isSafeInteger(node.zIndex)
    ) {
      slots.set(index, node.zIndex);
      reserved.add(node.zIndex);
    }
  });
  let next = 0;
  exchange.nodes.forEach((_, index) => {
    if (slots.has(index)) return;
    while (reserved.has(next)) next++;
    slots.set(index, next++);
  });
  const ordered = [...slots].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const ranks = new Map(ordered.map(([index], rank) => [index, rank]));
  return {
    exchange: {
      ...exchange,
      nodes: exchange.nodes.map((node, index) => ({
        ...node,
        zIndex: ranks.get(index),
      })),
    },
    blockers,
  };
}
