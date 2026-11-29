import { z } from "zod";
import {
  documentText,
  recordId,
  recordName,
  recordRevision,
  type ProjectRecords,
} from "../../domain/projectRecords.ts";

const edit = z.strictObject({
  exact: z.string().min(1),
  occurrence: z.number().int().nonnegative().optional(),
  replacement: z.string(),
});
export const documentWriteInput = z.strictObject({
  mode: z.enum(["create", "replace", "patch"]),
  requestId: recordId,
  resourceId: recordId.optional(),
  name: recordName.optional(),
  description: z.string().max(2048).optional(),
  format: z.string().min(1).max(16).optional(),
  content: documentText.optional(),
  baseVersionId: recordId.optional(),
  baseRevision: recordRevision.optional(),
  sourceVersionId: recordId.optional(),
  disposition: z.enum(["candidate", "adopted"]).optional(),
  edits: z.array(edit).min(1).max(2000).optional(),
});
export const documentGetInput = z.strictObject({
  resourceId: recordId,
  versionId: recordId.optional(),
  history: z.boolean().optional(),
});
export const documentAdoptInput = z.strictObject({
  resourceId: recordId,
  versionId: recordId,
  expectedRevision: recordRevision,
});
export function patchDocument(source: string, edits: z.infer<typeof edit>[]) {
  const ranges = edits
    .map(({ exact, occurrence, replacement }) => {
      let at = source.indexOf(exact);
      if (
        occurrence === undefined &&
        at >= 0 &&
        source.indexOf(exact, at + 1) !== -1
      )
        throw Error("锚点重复，请指定 occurrence。");
      for (let n = 0; n < (occurrence ?? 0) && at >= 0; n++)
        at = source.indexOf(exact, at + 1);
      if (at < 0) throw Error("补丁锚点不存在。");
      return { at, end: at + exact.length, replacement };
    })
    .sort((a, b) => a.at - b.at);
  let cursor = 0;
  const pieces = [];
  for (const { at, end, replacement } of ranges) {
    if (at < cursor) throw Error("补丁范围重叠。");
    pieces.push(source.slice(cursor, at), replacement);
    cursor = end;
  }
  return documentText.parse(pieces.join("") + source.slice(cursor));
}
export function writeDocument(
  state: ProjectRecords,
  input: z.infer<typeof documentWriteInput>,
  fingerprint: string,
) {
  for (const doc of state.documents) {
    const previous = doc.versions.find((v) => v.requestId === input.requestId);
    if (previous) {
      if (previous.fingerprint !== fingerprint)
        throw Error("同一 requestId 对应不同操作。");
      return {
        state,
        result: {
          resourceId: doc.id,
          versionId: previous.id,
          contentRevision: previous.revision,
          currentVersionId: doc.currentVersionId,
        },
      };
    }
  }
  const creating = input.mode === "create";
  const doc = creating
    ? undefined
    : state.documents.find((d) => d.id === input.resourceId);
  if (!creating && !doc) throw Error("当前项目中找不到文档。");
  if (
    creating &&
    (!input.name ||
      input.resourceId ||
      input.baseRevision ||
      input.baseVersionId ||
      input.sourceVersionId ||
      input.disposition === "candidate")
  )
    throw Error("新建文档需要名称和新版本。");
  if (
    input.mode === "patch"
      ? !input.edits || input.content !== undefined || input.format
      : input.content === undefined || input.edits || input.sourceVersionId
  )
    throw Error("文档写入参数不适用于此操作。");
  if (
    doc &&
    (doc.currentVersionId !== input.baseVersionId ||
      doc.revision !== input.baseRevision)
  )
    throw Error("文档修订冲突，请重新读取当前版本。");
  const source = doc?.versions.find(
    (v) => v.id === (input.sourceVersionId ?? input.baseVersionId),
  );
  if (doc && !source) throw Error("找不到此文档的来源版本。");
  const format = (input.format ?? source?.format ?? "md").toLowerCase();
  if (
    !/^(md|txt|srt|ass|vtt|html|css|js|jsx|ts|tsx|json|csv|tsv|svg|xml|yaml|yml|toml|ini|py|sh|sql|log|tex|rst|adoc)$/.test(
      format,
    )
  )
    throw Error("请选择可编辑文本文件格式。");
  const textKind = (f: string) => ["md", "txt", "srt", "ass"].includes(f);
  if (
    source &&
    (textKind(format) !== textKind(source.format) ||
      (["srt", "ass"].includes(source.format) && format !== source.format))
  )
    throw Error("不能改变文档资源类型或字幕格式。");
  const content =
    input.mode === "patch"
      ? patchDocument(source!.content, input.edits!)
      : input.content!;
  const revision = (doc?.revision ?? 0) + 1;
  const version = {
    id: crypto.randomUUID(),
    revision,
    format,
    content,
    requestId: input.requestId,
    fingerprint,
    createdAt: Date.now(),
  };
  const next = {
    id: doc?.id ?? crypto.randomUUID(),
    name: input.name ?? doc!.name,
    description: doc?.description ?? input.description ?? "",
    revision,
    currentVersionId:
      input.disposition === "candidate" ? doc!.currentVersionId : version.id,
    versions: [...(doc?.versions ?? []), version],
  };
  if (next.versions.length > 1000 || (!doc && state.documents.length >= 2000))
    throw Error("项目文档或历史版本已达到上限。");
  return {
    state: {
      ...state,
      documents: doc
        ? state.documents.map((d) => (d.id === doc.id ? next : d))
        : [...state.documents, next],
    },
    result: {
      resourceId: next.id,
      versionId: version.id,
      contentRevision: revision,
      currentVersionId: next.currentVersionId,
    },
  };
}
export function readDocument(
  state: ProjectRecords,
  input: z.infer<typeof documentGetInput>,
) {
  const doc = state.documents.find((d) => d.id === input.resourceId);
  const v = doc?.versions.find(
    (v) => v.id === (input.versionId ?? doc.currentVersionId),
  );
  if (!doc || !v) throw Error("找不到文档或指定版本。");
  return {
    resourceId: doc.id,
    name: doc.name,
    description: doc.description,
    currentVersionId: doc.currentVersionId,
    contentRevision: doc.revision,
    versionId: v.id,
    versionRevision: v.revision,
    format: v.format,
    content: v.content,
    ...(input.history
      ? {
          versions: doc.versions.map((item) => ({
            id: item.id,
            revision: item.revision,
            createdAt: item.createdAt,
            current: item.id === doc.currentVersionId,
          })),
        }
      : {}),
  };
}
export function adoptDocument(
  state: ProjectRecords,
  input: z.infer<typeof documentAdoptInput>,
) {
  const doc = state.documents.find((d) => d.id === input.resourceId);
  if (!doc || !doc.versions.some((v) => v.id === input.versionId))
    throw Error("找不到文档版本。");
  if (doc.revision !== input.expectedRevision) throw Error("文档修订冲突。");
  if (doc.currentVersionId === input.versionId)
    return {
      state,
      result: {
        contentRevision: doc.revision,
        currentVersionId: doc.currentVersionId,
      },
    };
  const next = {
    ...doc,
    currentVersionId: input.versionId,
    revision: doc.revision + 1,
  };
  return {
    state: {
      ...state,
      documents: state.documents.map((d) => (d === doc ? next : d)),
    },
    result: {
      contentRevision: next.revision,
      currentVersionId: next.currentVersionId,
    },
  };
}
