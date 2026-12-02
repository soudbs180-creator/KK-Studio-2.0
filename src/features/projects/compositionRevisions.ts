import { z } from "zod";
import type { ResourceVersions } from "./projectResourceVersions.ts";
import { DEFAULT_MAX_OUTPUT_BYTES } from "../../domain/agentWorkflow.ts";
import {
  recordId,
  recordName,
  recordAttributes,
  recordRevision,
  type Composition,
  type CompositionVersion,
  type ProjectRecords,
} from "../../domain/projectRecords.ts";

const operation = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("add_member"),
    clientMemberKey: recordId,
    resourceId: recordId.optional(),
    versionId: recordId.optional(),
    role: recordName,
  }),
  z.strictObject({ action: z.literal("remove_member"), memberId: recordId }),
  z.strictObject({
    action: z.literal("update_member"),
    memberId: recordId,
    role: recordName.optional(),
    resourceId: recordId.optional(),
    versionId: recordId.nullable().optional(),
  }),
  z.strictObject({
    action: z.literal("move_member"),
    memberId: recordId,
    position: z.number().int().nonnegative(),
  }),
]);
const command = z.strictObject({
  action: z.enum([
    "ensure",
    "update",
    "rename",
    "set_attributes",
    "move",
    "duplicate",
    "restore",
    "set_lifecycle",
  ]),
  compositionId: recordId.optional(),
  expectedRevision: recordRevision.optional(),
  revision: recordRevision.optional(),
  name: recordName.optional(),
  typeId: recordId.optional(),
  label: recordName.optional(),
  description: z.string().max(2048).optional(),
  operations: z.array(operation).max(2000).optional(),
  attributes: recordAttributes.optional(),
  unset: z.array(recordId).max(200).optional(),
  position: z.number().int().nonnegative().optional(),
  placement: z
    .union([
      z.strictObject({ before: recordId }),
      z.strictObject({ after: recordId }),
    ])
    .optional(),
  lifecycle: z.enum(["active", "archived", "deleted"]).optional(),
});
export const compositionEditInput = command
  .extend({
    action: z.enum([...command.shape.action.options, "batch"]),
    commands: z.array(command).min(1).max(100).optional(),
  })
  .superRefine((v, ctx) => {
    if (
      v.action === "batch"
        ? !v.commands ||
          Object.keys(v).some((k) => k !== "action" && k !== "commands")
        : v.commands !== undefined
    )
      ctx.addIssue({
        code: "custom",
        message: "批量操作需要独立的 commands。",
      });
  });
export const compositionGetInput = z.strictObject({
  compositionId: recordId.optional(),
  compositionIds: z.array(recordId).min(1).max(100).optional(),
  revision: recordRevision.optional(),
  memberId: recordId.optional(),
  role: recordName.optional(),
  cursor: recordId.optional(),
  limit: z.number().int().min(1).max(50).optional(),
  history: z.boolean().optional(),
});
export const compositionSearchInput = z.strictObject({
  text: z.string().max(512).optional(),
  type: recordId.optional(),
  attributes: recordAttributes.optional(),
  lifecycle: z.array(z.enum(["active", "archived", "deleted"])).optional(),
  limit: z.number().int().min(1).max(50).optional(),
  cursor: recordId.optional(),
  order: z
    .strictObject({
      by: z.enum(["createdAt", "updatedAt", "position"]),
      direction: z.enum(["asc", "desc"]),
    })
    .optional(),
});
export const compositionTypesInput = z.strictObject({
  text: z.string().max(240).optional(),
});
const latest = (c: Composition) => c.versions[c.versions.length - 1];
const summary = (c: Composition) => {
  const { members, ...props } = latest(c);
  return { id: c.id, ...props, memberCount: members.length };
};
function snapshot(c: Composition, v: CompositionVersion): Composition {
  if (c.versions.length >= 2000) throw Error("组合历史版本达到上限。");
  return {
    id: c.id,
    versions: [
      ...c.versions,
      { ...v, revision: latest(c).revision + 1, updatedAt: Date.now() },
    ],
  };
}
function apply(
  state: ProjectRecords,
  cmd: z.infer<typeof command>,
  resources: ReadonlySet<string>,
  versions: ResourceVersions,
) {
  let list = [...state.compositions];
  const source = list.find((c) => c.id === cmd.compositionId);
  const old = source && latest(source);
  if (cmd.action !== "ensure" && !source) throw Error("找不到此项目中的组合。");
  if (source && cmd.expectedRevision !== old!.revision)
    throw Error("组合修订冲突，请重新读取。");
  const resource = (id: string | undefined, version?: string) => {
    if (version && (!id || !versions.get(id)?.has(version)))
      throw Error("该版本不属于所选项目资源。");
    if (id && !resources.has(id) && !state.documents.some((d) => d.id === id))
      throw Error("成员资源不在当前项目。");
  };
  const name = cmd.name ?? old?.name,
    typeId = cmd.typeId ?? cmd.label ?? old?.typeId;
  if (!name || !typeId) throw Error("组合需要名称和类型。");
  if (cmd.action === "ensure") {
    const existing = list.find(
      (c) =>
        latest(c).name === name &&
        latest(c).typeId === typeId &&
        latest(c).lifecycle === "active",
    );
    if (existing) return { state, result: summary(existing) };
  }
  const isNew = cmd.action === "ensure" || cmd.action === "duplicate";
  if (isNew && list.length >= 2000) throw Error("项目组合达到上限。");
  let current: CompositionVersion = old
    ? { ...old }
    : {
        revision: 1,
        name,
        typeId,
        description: "",
        attributes: {},
        members: [],
        lifecycle: "active",
        position: list.length,
        updatedAt: Date.now(),
      };
  if (cmd.action === "restore") {
    const version = source!.versions.find((v) => v.revision === cmd.revision);
    if (!version) throw Error("找不到组合历史修订。");
    current = { ...version };
  } else {
    current = {
      ...current,
      name,
      typeId,
      description: cmd.description ?? current.description,
      attributes: { ...current.attributes, ...cmd.attributes },
      members: [...current.members],
      lifecycle: cmd.lifecycle ?? current.lifecycle,
    };
    for (const key of cmd.unset ?? []) delete current.attributes[key];
    if (cmd.action === "duplicate")
      current.members = current.members.map((m) => ({
        ...m,
        id: crypto.randomUUID(),
      }));
    for (const op of cmd.operations ?? []) {
      if (op.action === "add_member") {
        resource(op.resourceId, op.versionId);
        if (
          current.members.some((m) => m.clientMemberKey === op.clientMemberKey)
        )
          throw Error("组合成员键已存在。");
        current.members.push({
          id: crypto.randomUUID(),
          clientMemberKey: op.clientMemberKey,
          role: op.role,
          resourceId: op.resourceId,
          ...(op.versionId ? { versionId: op.versionId } : {}),
        });
        continue;
      }
      const index = current.members.findIndex((m) => m.id === op.memberId);
      if (index < 0) throw Error("组合成员不存在。");
      if (op.action === "remove_member") current.members.splice(index, 1);
      else if (op.action === "move_member") {
        if (op.position >= current.members.length)
          throw Error("成员位置超出范围。");
        const [item] = current.members.splice(index, 1);
        current.members.splice(op.position, 0, item);
      } else {
        const m = current.members[index];
        const id = op.resourceId ?? m.resourceId;
        const versionId =
          op.versionId === undefined && id === m.resourceId
            ? m.versionId
            : (op.versionId ?? undefined);
        resource(id, versionId);
        current.members[index] = {
          ...m,
          role: op.role ?? m.role,
          resourceId: id,
          versionId,
        };
      }
    }
  }
  if (current.members.length > 2000) throw Error("组合成员达到上限。");
  const id = isNew ? crypto.randomUUID() : source!.id;
  if (isNew) current.position = list.length;
  if (cmd.action === "move" || cmd.placement || cmd.position !== undefined) {
    const others = list
      .filter((c) => c.id !== id)
      .sort((a, b) => latest(a).position - latest(b).position);
    let pos = cmd.position;
    if (cmd.placement) {
      const before = "before" in cmd.placement;
      const target = Object.values(cmd.placement)[0];
      const index = others.findIndex((c) => c.id === target);
      if (index < 0) throw Error("参照组合不存在。");
      pos = index + (before ? 0 : 1);
    }
    if (pos === undefined || pos > others.length)
      throw Error("组合位置超出范围。");
    current.position = pos;
    list = others.map((c, i) => {
      const position = i >= pos ? i + 1 : i;
      return position === latest(c).position
        ? c
        : snapshot(c, { ...latest(c), position });
    });
  }
  const saved = isNew
    ? { id, versions: [{ ...current, revision: 1, updatedAt: Date.now() }] }
    : snapshot(source!, current);
  return {
    state: {
      ...state,
      compositions: [...list.filter((c) => c.id !== id), saved],
    },
    result: summary(saved),
  };
}
function fitsToolReply(value: unknown) {
  return (
    new TextEncoder().encode(JSON.stringify(value)).byteLength <=
    DEFAULT_MAX_OUTPUT_BYTES
  );
}

export function editCompositions(
  state: ProjectRecords,
  cmd: z.infer<typeof compositionEditInput>,
  resources: ReadonlySet<string>,
  versions: ResourceVersions = new Map(),
) {
  if (cmd.action !== "batch") {
    const changed = apply(state, command.parse(cmd), resources, versions);
    if (fitsToolReply(changed.result)) return changed;
    const { id, revision } = changed.result;
    return {
      state: changed.state,
      result: { id, revision, summaryOnly: true },
    };
  }
  const results = [];
  let next = state;
  for (const c of cmd.commands!) {
    const changed = apply(next, c, resources, versions);
    results.push(changed.result);
    next = changed.state;
  }
  if (fitsToolReply({ results })) return { state: next, result: { results } };
  const receipt = {
    results: results.map(({ id, revision }) => ({ id, revision })),
    summaryOnly: true,
  };
  if (!fitsToolReply(receipt)) throw Error("批量回执超过容量，请分批提交。");
  return { state: next, result: receipt };
}
function page<T extends { id: string }>(
  items: T[],
  cursor?: string,
  limit = 50,
) {
  const start = cursor ? items.findIndex((i) => i.id === cursor) + 1 : 0;
  if (cursor && !start) throw Error("游标已失效，请重新查询。");
  const hits = items.slice(start, start + limit);
  return {
    items: hits,
    nextCursor:
      start + hits.length < items.length ? hits.at(-1)?.id : undefined,
  };
}
export function readComposition(
  state: ProjectRecords,
  input: z.infer<typeof compositionGetInput>,
) {
  const find = (id: string) => {
    const c = state.compositions.find((v) => v.id === id);
    if (!c) throw Error("找不到组合。");
    return c;
  };
  if (input.compositionIds) {
    if (
      input.compositionId ||
      input.role ||
      input.memberId ||
      input.revision ||
      input.cursor ||
      input.limit ||
      input.history
    )
      throw Error("批量读取不能同时指定单个组合筛选。");
    return {
      items: input.compositionIds.map((id) => ({ id, ...latest(find(id)) })),
    };
  }
  if (!input.compositionId) throw Error("请选择组合。");
  const c = find(input.compositionId),
    v =
      input.revision === undefined
        ? latest(c)
        : c.versions.find((v) => v.revision === input.revision);
  if (!v) throw Error("找不到指定修订。");
  const members = page(
    v.members.filter(
      (m) =>
        (!input.role || m.role === input.role) &&
        (!input.memberId || m.id === input.memberId),
    ),
    input.cursor,
    input.limit,
  );
  return {
    ...v,
    id: c.id,
    members: members.items,
    nextCursor: members.nextCursor,
    ...(input.history ? { revisions: c.versions.map((v) => v.revision) } : {}),
  };
}
export function searchCompositions(
  state: ProjectRecords,
  input: z.infer<typeof compositionSearchInput>,
  resourceNames: Map<string, string>,
) {
  const text = input.text?.toLowerCase() ?? "",
    order = input.order ?? { by: "updatedAt", direction: "desc" };
  if (order.by === "position" && order.direction !== "asc")
    throw Error("位置只支持升序。");
  const hits = state.compositions.filter((c) => {
    const v = latest(c);
    return (
      (input.lifecycle ?? ["active"]).includes(v.lifecycle) &&
      (!input.type || v.typeId === input.type) &&
      Object.entries(input.attributes ?? {}).every(
        ([k, val]) => v.attributes[k] === val,
      ) &&
      [
        v.name,
        v.description,
        ...Object.values(v.attributes),
        ...v.members.map((m) => resourceNames.get(m.resourceId ?? "") ?? ""),
      ].some((s) => s.toLowerCase().includes(text))
    );
  });
  const key = (c: Composition) =>
    order.by === "createdAt" ? c.versions[0].updatedAt : latest(c)[order.by];
  const response = page(
    hits
      .sort(
        (a, b) =>
          (key(a) - key(b)) * (order.direction === "asc" ? 1 : -1) ||
          a.id.localeCompare(b.id),
      )
      .map(summary),
    input.cursor,
    input.limit,
  );
  while (response.items.length > 1 && !fitsToolReply(response)) {
    response.items.pop();
    response.nextCursor = response.items.at(-1)!.id;
  }
  if (fitsToolReply(response)) return response;
  const { id, revision, name, typeId } = response.items[0];
  return {
    items: [{ id, revision, name, typeId, summaryOnly: true }],
    nextCursor: response.nextCursor,
  };
}
