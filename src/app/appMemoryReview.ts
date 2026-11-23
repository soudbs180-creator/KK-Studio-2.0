import { z } from "zod";
import { isTeamTextSafe } from "../features/agent/index.ts";
import {
  formatNamespaceKey,
  MEMORY_CONTENT_MAX_LENGTH,
  type MemoryService,
} from "../features/memory/index.ts";
import type { ToolDefinition } from "../domain/agentWorkflow.ts";
import type { CreationProject } from "../features/creation/index.ts";

const scopeSchema = z.enum(["global", "project", "session"]);
const id = z.string().min(1).max(160);
const fingerprint = z.string().regex(/^[a-f0-9]{64}$/);
const record = z.strictObject({
  scope: scopeSchema,
  id,
  expectedFingerprint: fingerprint,
});
type ReviewRequest = Readonly<{
  operation: "list" | "edit" | "delete" | "restore";
  scope: z.infer<typeof scopeSchema>;
  projectId?: string;
  chatId?: string;
  id?: string;
  content?: string;
  expectedFingerprint?: string;
}>;

export interface AppMemoryReview {
  service: Pick<
    MemoryService,
    "load" | "updateRecord" | "deleteRecord" | "restoreRecord"
  >;
  authorize(request: ReviewRequest, signal: AbortSignal): Promise<boolean>;
}

export function memoryReviewActions(
  options: AppMemoryReview,
  getProject: () => CreationProject | undefined,
): ToolDefinition[] {
  async function authorize(request: ReviewRequest, signal: AbortSignal) {
    const project = getProject();
    const { scope } = request;
    if (scope !== "global" && !project) throw new Error("没有活动项目。");
    if (scope === "session" && !project?.activeChatId)
      throw new Error("没有活动聊天。");
    if (
      !(await options.authorize(
        {
          ...request,
          projectId: project?.id,
          chatId: project?.activeChatId,
        },
        signal,
      ))
    )
      throw new Error("未批准记忆审阅。");
    function assertCurrent() {
      signal.throwIfAborted();
      const current = getProject();
      if (
        current?.id !== project?.id ||
        current?.activeChatId !== project?.activeChatId
      )
        throw new Error("项目或聊天已切换。");
    }
    assertCurrent();
    const namespace = formatNamespaceKey(
      scope,
      scope === "project"
        ? project?.id
        : scope === "session"
          ? JSON.stringify([project?.id, project?.activeChatId])
          : undefined,
    );
    return { namespace, assertCurrent };
  }

  const page = z.strictObject({
    scope: scopeSchema,
    offset: z.int().nonnegative().default(0),
    limit: z.int().min(1).max(10).default(10),
  });
  const edit = record.extend({
    content: z.string().trim().min(1).max(MEMORY_CONTENT_MAX_LENGTH),
  });
  return [
    {
      name: "kk_memory_list",
      description: "经宿主批准后分页审阅本机记忆，包含可恢复的删除项。",
      riskLevel: "read_only",
      parameters: page,
      async execute(input, { signal }) {
        const { scope, offset, limit } = page.parse(input);
        const { namespace, assertCurrent } = await authorize(
          { operation: "list", scope },
          signal,
        );
        const store = await options.service.load(namespace);
        assertCurrent();
        const records = store.records.filter(({ content }) =>
          isTeamTextSafe(content),
        );
        return {
          total: records.length,
          records: records
            .slice(offset, offset + limit)
            .map(
              ({
                id,
                content,
                fingerprint,
                memoryType,
                active,
                deletedAt,
                provenance,
              }) => ({
                id,
                content,
                fingerprint,
                memoryType,
                active,
                deletedAt,
                provenance,
              }),
            ),
        };
      },
    },
    {
      name: "kk_memory_edit",
      description: "经宿主批准后，按审阅时的指纹更新一条记忆。",
      riskLevel: "mutating",
      parameters: edit,
      async execute(input, { signal }) {
        const { id, scope, content, expectedFingerprint } = edit.parse(input);
        if (!isTeamTextSafe(content)) throw new Error("记忆含受限内容。");
        const { namespace, assertCurrent } = await authorize(
          { operation: "edit", scope, id, content, expectedFingerprint },
          signal,
        );
        await options.service.updateRecord(
          id,
          content,
          namespace,
          expectedFingerprint,
          assertCurrent,
        );
        return { id, status: "edited" };
      },
    },
    ...(["delete", "restore"] as const).map((operation): ToolDefinition => ({
      name: "kk_memory_" + operation,
      description:
        operation === "delete"
          ? "经宿主批准后软删除一条记忆。"
          : "经宿主批准后恢复一条记忆。",
      riskLevel: "mutating",
      parameters: record,
      async execute(input, { signal }) {
        const { id, scope, expectedFingerprint } = record.parse(input);
        const { namespace, assertCurrent } = await authorize(
          { operation, scope, id, expectedFingerprint },
          signal,
        );
        const change =
          operation === "delete" ? "deleteRecord" : "restoreRecord";
        await options.service[change](
          id,
          namespace,
          expectedFingerprint,
          assertCurrent,
        );
        return { id, status: operation === "delete" ? "deleted" : "restored" };
      },
    })),
  ];
}
