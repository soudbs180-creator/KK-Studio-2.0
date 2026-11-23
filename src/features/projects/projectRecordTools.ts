import { z } from "zod";
import { projectResourceVersions } from "./projectResourceVersions.ts";
import type { ToolDefinition } from "../../domain/agentWorkflow.ts";
import type { CreationProject } from "../../domain/creationTypes.ts";
import {
  emptyProjectRecords,
  type ProjectRecords,
} from "../../domain/projectRecords.ts";
import {
  readDocument,
  writeDocument,
  adoptDocument,
  documentWriteInput,
  documentGetInput,
  documentAdoptInput,
} from "./documentRevisions.ts";
import {
  compositionEditInput,
  compositionGetInput,
  compositionSearchInput,
  compositionTypesInput,
  editCompositions,
  readComposition,
  searchCompositions,
} from "./compositionRevisions.ts";

export type SaveProjectRecords = (
  id: string,
  previous: ProjectRecords | undefined,
  next: ProjectRecords,
) => Promise<void>;
export function projectRecordTools(
  getProject: () => CreationProject | undefined,
  save: SaveProjectRecords,
): ToolDefinition[] {
  function names(p: CreationProject) {
    const map = new Map<string, string>();
    for (const ref of p.projectAssetRefs ?? []) map.set(ref.id, ref.name);
    for (const item of p.items) {
      map.set(item.id, item.title);
      if (item.assetId) map.set(item.assetId, item.title);
    }
    for (const doc of p.projectRecords?.documents ?? [])
      map.set(doc.id, doc.name);
    return map;
  }
  function tool<T extends Record<string, unknown>>(
    name: string,
    description: string,
    schema: z.ZodType<T>,
    mutates: boolean,
    run: (
      s: ProjectRecords,
      input: T,
      p: CreationProject,
      fingerprint: string,
    ) => { result: unknown; state?: ProjectRecords },
  ): ToolDefinition {
    return {
      name,
      description,
      parameters: schema,
      riskLevel: mutates ? "mutating" : "read_only",
      async execute(raw, { signal }) {
        const bound = getProject();
        if (!bound) throw Error("请先打开项目。");
        const input = schema.parse(raw);
        const fingerprint =
          name === "kk_document_write"
            ? Array.from(
                new Uint8Array(
                  await crypto.subtle.digest(
                    "SHA-256",
                    new TextEncoder().encode(JSON.stringify(input)),
                  ),
                ),
                (n) => n.toString(16).padStart(2, "0"),
              ).join("")
            : "";
        signal.throwIfAborted();
        const current = getProject();
        if (
          !current ||
          current.id !== bound.id ||
          current.activeChatId !== bound.activeChatId
        )
          throw Error("项目或聊天已切换。");
        const state = current.projectRecords ?? emptyProjectRecords();
        const changed = run(state, input, current, fingerprint);
        if (changed.state && changed.state !== state)
          await save(current.id, current.projectRecords, changed.state);
        return changed.result;
      },
    };
  }
  return [
    tool(
      "kk_document_write",
      "创建、替换或原子应用文档锚点补丁。更新必须携带读取到的 baseRevision 和 baseVersionId。",
      documentWriteInput,
      true,
      (s, i, _p, f) => writeDocument(s, i, f),
    ),
    tool(
      "kk_document_get",
      "读取指定文档版本、当前修订与历史。",
      documentGetInput,
      false,
      (s, i) => ({ result: readDocument(s, i) }),
    ),
    tool(
      "kk_document_list",
      "列出项目中的文本资源和当前修订。",
      z.strictObject({}),
      false,
      (s) => ({
        result: s.documents.map((d) => ({
          resourceId: d.id,
          name: d.name,
          currentVersionId: d.currentVersionId,
          contentRevision: d.revision,
        })),
      }),
    ),
    tool(
      "kk_document_adopt",
      "用预期修订采纳候选或恢复历史文档版本。",
      documentAdoptInput,
      true,
      adoptDocument,
    ),
    tool(
      "kk_composition_edit",
      "新建、修订、移动、复制或批量编辑组合与成员。修改须提供 expectedRevision。",
      compositionEditInput,
      true,
      (s, i, p) =>
        editCompositions(
          s,
          i,
          new Set(names(p).keys()),
          projectResourceVersions(p),
        ),
    ),
    tool(
      "kk_composition_get",
      "读取单个组合的指定修订、成员分页或批量读取多个组合。",
      compositionGetInput,
      false,
      (s, i) => ({ result: readComposition(s, i) }),
    ),
    tool(
      "kk_composition_search",
      "依名称、类型、成员、属性、顺序和归档状态检索组合。",
      compositionSearchInput,
      false,
      (s, i, p) => ({ result: searchCompositions(s, i, names(p)) }),
    ),
    tool(
      "kk_composition_type_list",
      "列出当前项目使用的组合类型。",
      compositionTypesInput,
      false,
      (s, i) => ({
        result: [
          ...new Set(
            s.compositions.flatMap((c) => c.versions.map((v) => v.typeId)),
          ),
        ]
          .filter((id) =>
            id.toLowerCase().includes(i.text?.toLowerCase() ?? ""),
          )
          .map((id) => ({ id, label: id })),
      }),
    ),
  ];
}
