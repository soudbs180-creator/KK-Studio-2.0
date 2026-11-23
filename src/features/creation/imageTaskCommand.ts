import { positionNewMediaResults } from "./archivedTaskResult.ts";
import { parsePromptMentions } from "../../domain/promptMentions.ts";
import { validateMediaTaskInput } from "./mediaTaskInput.ts";
import type { CanvasCollectionItem } from "../../domain/canvasItems.ts";
import { assertImageCapabilityConnection } from "./imageCapabilitySubmission.ts";
import {
  hasImageReferenceSource,
  uniqueImageReferences,
} from "../../domain/imageReferences.ts";
import {
  MODEL_PROVIDER_STORAGE_KEY,
  parseModelProvider,
} from "../../domain/modelProvider.ts";
import { reconcileProjectCanvas } from "../../domain/projectCanvas.ts";
import type { ProviderConnection } from "../../domain/providerConnections.ts";
import {
  protocolBindingMatches,
  providerNeedsKey,
} from "../../domain/providerProtocol.ts";
import { enabledModelsForConnection } from "../models/index.ts";
import {
  loadStoredAsset,
  type StoredGeneratedAsset,
} from "./assetRepository.ts";
import { hasApiKey } from "./providerCredentials.ts";
import {
  createTask,
  modelSupportsKind,
  type CreateProjectInput,
  type CreationAttachment,
  type CreationProject,
  type CreationTask,
} from "./model.ts";
import {
  addProviderConnection,
  connectionFromModelProfile,
  readProviderConnections,
} from "./providerRegistry.ts";
import {
  assertSubmissionConnection,
  assertSynchronousProviderSubmission,
  ProviderSubmissionError,
  selectSubmissionConnection,
} from "./providerSubmission.ts";

export class ImageTaskCommandError extends Error {
  readonly configure: boolean;
  /** Present only when a selected model has no API Key; never holds the key itself. */
  readonly missingCredential?: ProviderConnection;
  constructor(
    message: string,
    configure = false,
    missingCredential?: ProviderConnection,
  ) {
    super(message);
    this.configure = configure;
    this.missingCredential = missingCredential;
  }
}

/** Re-read after every await before sending; captured UI state is not authority. */
export function assertLiveTextTask(
  project: CreationProject | undefined,
  expected: CreationTask,
): void {
  const task = project?.tasks.find((item) => item.id === expected.id);
  if (
    !task ||
    !["queued", "running"].includes(task.status) ||
    task.idempotencyKey !== expected.idempotencyKey ||
    task.model !== expected.model ||
    task.prompt !== expected.prompt ||
    task.providerBaseUrl !== expected.providerBaseUrl ||
    task.providerCredentialRef !== expected.providerCredentialRef ||
    !protocolBindingMatches(
      {
        baseUrl: task.providerBaseUrl ?? "",
        protocol: task.providerProtocol,
        authMode: task.providerAuthMode,
      },
      {
        baseUrl: expected.providerBaseUrl ?? "",
        protocol: expected.providerProtocol,
        authMode: expected.providerAuthMode,
      },
    ) ||
    task.kind !== expected.kind ||
    task.originChatId !== expected.originChatId ||
    task.sourceItemId !== expected.sourceItemId ||
    JSON.stringify(task.media) !== JSON.stringify(expected.media) ||
    JSON.stringify(task.attachments) !== JSON.stringify(expected.attachments) ||
    (task.originChatId !== undefined && !project?.chats?.[task.originChatId]) ||
    !task.sourceItemId ||
    !project?.items.some((item) => item.id === task.sourceItemId)
  )
    throw new ImageTaskCommandError(
      "任务或来源节点已变化，本次未提交；请从当前节点重新生成。",
    );
}

export function validateImageTaskInput(input: CreateProjectInput): void {
  if (!input.prompt.trim())
    throw new ImageTaskCommandError("请先填写图片描述。");
  if (input.prompt.length > 4000)
    throw new ImageTaskCommandError("图片描述不能超过 4000 字。");
  if (input.privacyMode === "platform_backed")
    throw new ImageTaskCommandError(
      "该生成模式未开放；请使用自带 Key 的 BYOK 本地模式提交。",
    );
  if (input.privacyMode === "local_only" && !input.imageCapability)
    throw new ImageTaskCommandError(
      "仅本地模式需要可执行的 ComfyUI 工作流；请使用自带 Key 的 BYOK 本地模式提交。",
    );
  if (!input.model.trim())
    throw new ImageTaskCommandError("请选择本次创作使用的模型。", true);
  if (
    (!input.imageCapability && !supportsSelectedModel(input)) ||
    input.kind !== "image"
  )
    throw new ImageTaskCommandError("当前模型不支持图片创作，请改用图片模型。");
  const count = input.outputCount ?? 1;
  if (!Number.isInteger(count) || count < 1 || count > 64)
    throw new ImageTaskCommandError("图片数量必须为 1 至 64 的整数。");
}

function supportsSelectedModel(input: CreateProjectInput): boolean {
  const connection = readProviderConnections().find(
    (item) => item.id === input.providerConnectionId,
  );
  const declaration =
    connection &&
    enabledModelsForConnection(connection).find(
      (model) => model.id === input.model,
    );
  return declaration && declaration.kind !== "unknown"
    ? declaration.kind === input.kind
    : modelSupportsKind(input.model, input.kind);
}
function withValidSize(
  input: CreateProjectInput,
  connection: ProviderConnection,
): ProviderConnection {
  if (
    input.kind === "image" &&
    input.imageSize &&
    !enabledModelsForConnection(connection)
      .find((model) => model.id === input.model)
      ?.sizes?.includes(input.imageSize)
  )
    throw new ImageTaskCommandError(
      "当前模型未声明支持此尺寸，请重新选择尺寸或使用自适应。",
    );
  return connection;
}

async function hasConnectionCredentials(
  connection: Pick<
    ProviderConnection,
    "baseUrl" | "credentialRef" | "protocol" | "authMode"
  >,
): Promise<boolean> {
  return (
    !providerNeedsKey({ ...connection, baseUrl: connection.baseUrl! }) ||
    (await hasApiKey(connection.baseUrl!, connection.credentialRef))
  );
}

/** Every entry uses this binding check; an existing project never swaps accounts. */
export async function prepareImageTask(
  input: CreateProjectInput,
  project?: CreationProject,
): Promise<ProviderConnection> {
  parsePromptMentions(
    input.prompt,
    Object.fromEntries(
      input.attachments.map((attachment, index) => [
        String(index + 1),
        attachment.assetId ?? attachment.id,
      ]),
    ),
    Object.fromEntries(
      input.attachments.map((attachment) => [
        attachment.id,
        attachment.assetId ?? attachment.id,
      ]),
    ),
  );
  if (
    !input.providerConnectionId &&
    project?.composerDraft.providerConnectionId
  )
    input = {
      ...input,
      providerConnectionId: project.composerDraft.providerConnectionId,
    };
  if (input.kind === "text") {
    if (input.media !== undefined)
      throw new ImageTaskCommandError("文案任务不能使用媒体参数。");
    if (!input.prompt.trim() || input.prompt.length > 4000)
      throw new ImageTaskCommandError("请填写不超过 4000 字的文案描述。");
    if (input.privacyMode && input.privacyMode !== "byok_local")
      throw new ImageTaskCommandError(
        "文案生成当前仅支持 BYOK 本地模式，草稿已保留。",
      );
    if (!supportsSelectedModel(input))
      throw new ImageTaskCommandError(
        "请在设置中配置文本模型连接，草稿已保留。",
        true,
      );
    if (input.attachments.length || (input.outputCount ?? 1) !== 1)
      throw new ImageTaskCommandError(
        "文案生成仅支持单份纯文本，不接收图片附件。",
      );
  } else if (input.kind === "video" || input.kind === "audio") {
    validateMediaTaskInput(input);
    if (!input.providerConnectionId)
      throw new ImageTaskCommandError(
        "请先选择视频或语音的模型连接，草稿已保留。",
        true,
      );
    await validateMediaReferences();
    async function validateMediaReferences() {
      for (const attachment of input.attachments) {
        const asset = attachment.assetId
          ? await loadStoredAsset(attachment.assetId)
          : null;
        if (
          !asset ||
          asset.mime !== attachment.mime ||
          !asset.preview.startsWith(`data:${asset.mime};base64,`)
        )
          throw new ImageTaskCommandError(
            "参考素材原件缺失或 MIME 不匹配，未提交生成。",
          );
      }
    }
  } else {
    if (input.media !== undefined)
      throw new ImageTaskCommandError("图片任务不能使用媒体参数。");
    validateImageTaskInput(input);
  }
  if (input.providerConnectionId) {
    return prepareSelectedImageConnection(input);
  }

  if (!project) {
    const profile = parseModelProvider(
      localStorage.getItem(MODEL_PROVIDER_STORAGE_KEY),
    ).profile;
    const connection = connectionFromModelProfile(profile);
    assertSynchronousProviderSubmission(connection.baseUrl, input.model);
    if (
      !(await hasConnectionCredentials({
        ...profile,
        credentialRef: connection.credentialRef,
      }))
    )
      throw new ImageTaskCommandError(
        "请先配置模型连接；当前草稿已保留，配置后再次提交。",
        true,
        connection,
      );
    if (!readProviderConnections().some((item) => item.id === connection.id))
      addProviderConnection(connection);
  }
  const unbound =
    !project ||
    (!project.providerBaseUrl &&
      !project.providerCredentialRef &&
      project.tasks.length === 0);
  if (unbound) {
    if (!readProviderConnections().length)
      throw new ImageTaskCommandError(
        "请先配置模型连接；当前草稿已保留，配置后再次提交。",
        true,
      );
    return withValidSize(
      input,
      await selectSubmissionConnection(
        input.attachments.length,
        input.kind === "text" ? "text" : "image",
        input.model,
        input.outputCount ?? 1,
        {
          operation:
            input.imageEdit?.nativeMask || input.imageOperation === "inpaint"
              ? "inpaint"
              : undefined,
          localEdit: Boolean(input.imageEdit),
        },
      ),
    );
  }
  const legacyConnections = readProviderConnections().filter(
    (item) =>
      item.baseUrl === project.providerBaseUrl &&
      item.credentialRef === project.providerCredentialRef,
  );
  const previousConnectionId = project.tasks.at(-1)?.providerConnectionId;
  if (!previousConnectionId && legacyConnections.length > 1)
    throw new ProviderSubmissionError(
      "原项目的连接身份存在多个账号绑定，请明确选择连接后重试；本次未提交。",
    );
  const binding = {
    id: previousConnectionId ?? legacyConnections[0]?.id,
    baseUrl: project.providerBaseUrl,
    credentialRef: project.providerCredentialRef,
    protocol: project.providerProtocol,
    authMode: project.providerAuthMode,
    referenceCount: input.attachments.length,
    operation:
      input.imageEdit?.nativeMask || input.imageOperation === "inpaint"
        ? ("inpaint" as const)
        : undefined,
    localEdit: Boolean(input.imageEdit),
    outputCount: input.outputCount ?? 1,
    kind: input.kind,
    model: input.model,
  };
  const connection = assertSubmissionConnection(binding);
  if (!(await hasConnectionCredentials(connection)))
    throw new ImageTaskCommandError(
      "原绑定连接缺少密钥，请配置后重试；当前草稿已保留。",
      true,
      connection,
    );
  return withValidSize(input, assertSubmissionConnection(binding));
}

export function appendImageTask(
  project: CreationProject,
  input: CreateProjectInput,
  connection: ProviderConnection,
  sourceItemId?: string,
) {
  if (sourceItemId && !project.items.some((item) => item.id === sourceItemId))
    throw new ImageTaskCommandError("来源节点已删除，未提交生成。");
  const bound = {
    ...project,
    providerBaseUrl: connection.baseUrl,
    providerName: connection.provider,
    providerCredentialRef: connection.credentialRef,
    providerProtocol: connection.protocol,
    providerAuthMode: connection.authMode,
  };
  const task = {
    ...createTask({
      ...bound,
      prompt: input.prompt,
      model: input.model,
      kind: input.kind,
      attachments: input.attachments,
      composerDraft: {
        ...bound.composerDraft,
        media: input.media,
        outputCount: input.outputCount ?? 1,
        privacyMode: input.privacyMode ?? "byok_local",
      },
    }),
    sourceItemId,
    providerConnectionId: connection.id,
    imageSize: input.imageSize,
    imageEdit: input.imageEdit,
    imageCapability: input.imageCapability,
    imageEditContext: input.imageEditContext,
  };
  return {
    task,
    project: {
      ...bound,
      tasks: [...bound.tasks, task],
      items: bound.items.map((item) =>
        item.id === sourceItemId
          ? { ...item, generationStatus: "pending" as const }
          : item,
      ),
      updatedAt: Date.now(),
    },
  };
}

/** Publish each archived result once. A deleted source does not prevent archival. */
export function appendImageTaskResults(
  project: CreationProject,
  results: CanvasCollectionItem[],
  sourceItemId: string | null | undefined,
): CreationProject {
  const added = results.filter(
    (result) => !project.items.some((item) => item.id === result.id),
  );
  const items = [...project.items, ...added];
  const canvas = reconcileProjectCanvas(project.canvas, items);
  positionNewMediaResults(project.canvas, canvas, items);
  if (sourceItemId && project.items.some((item) => item.id === sourceItemId)) {
    canvas.edges = [
      ...canvas.edges,
      ...added.map((result) => ({
        id: `result-${result.id}`,
        source: sourceItemId,
        target: result.id,
        kind: "result" as const,
      })),
    ];
  }
  return { ...project, items, canvas };
}

/** Read archived originals only; an unreadable reference can never become text-to-image. */
export async function canvasImageAttachments(
  project: CreationProject,
  source: CanvasCollectionItem,
  read: (id: string) => Promise<StoredGeneratedAsset | null> = loadStoredAsset,
): Promise<CreationAttachment[]> {
  const incoming = project.canvas.edges
    .filter((edge) => edge.target === source.id && edge.kind !== "result")
    .map((edge) => project.items.find((item) => item.id === edge.source))
    .filter((item) => item?.kind !== "text");
  const sources =
    source.kind === "image" && hasImageReferenceSource(source)
      ? [source, ...incoming]
      : incoming;
  if (sources.some((item) => item?.referenceSlot === "Mask"))
    throw new ImageTaskCommandError(
      "蒙版必须通过专用编辑流程绘制，不能作为普通参考图片提交。",
    );
  const attachments: CreationAttachment[] = [];
  const references =
    source.kind === "video" || source.kind === "audio"
      ? sources
      : uniqueImageReferences(sources);
  for (const item of references) {
    if (
      !item ||
      (!["video", "audio"].includes(source.kind) && item.kind !== "image") ||
      !item.assetId
    )
      throw new ImageTaskCommandError(
        "参考图片尚未归档，未提交生成；请重新导入原件。",
      );
    const asset = await read(item.assetId);
    if (
      !asset ||
      (source.kind === "image" &&
        !/^image\/(png|jpeg|webp|gif)$/.test(asset.mime)) ||
      !/^(image\/(png|jpeg|webp|gif)|video\/(mp4|webm)|audio\/(mpeg|wav|ogg))$/.test(
        asset.mime,
      )
    )
      throw new ImageTaskCommandError(
        "参考素材原件缺失或格式不支持，未提交生成。",
      );
    const encoded = asset.preview.match(
      /^data:(?:image\/(?:png|jpeg|webp|gif)|video\/(?:mp4|webm)|audio\/(?:mpeg|wav|ogg));base64,([A-Za-z0-9+/]+={0,2})$/,
    )?.[1];
    if (!encoded)
      throw new ImageTaskCommandError("参考素材原件无法读取，未提交生成。");
    const size = atob(encoded).length;
    attachments.push({
      id: item.id,
      assetId: item.assetId,
      name: item.title,
      mime: asset.mime,
      size,
      ...(item.referenceSlot ? { role: item.referenceSlot } : {}),
      ...(item.referenceFrame ? { referenceFrame: item.referenceFrame } : {}),
      dataUrl: `kk-asset:${item.assetId}`,
    });
  }
  return attachments;
}

async function prepareSelectedImageConnection(
  input: CreateProjectInput,
): Promise<ProviderConnection> {
  const selected = readProviderConnections().find(
    (item) => item.id === input.providerConnectionId,
  );
  if (
    !selected ||
    !enabledModelsForConnection(selected).some(
      (model) => model.id === input.model,
    )
  )
    throw new ImageTaskCommandError(
      "选择的供应商或模型已移除或停用，请在模型设置中核对后重新选择。",
      true,
    );
  const binding = {
    imageCapability: input.imageCapability,
    id: selected.id,
    baseUrl: selected.baseUrl,
    credentialRef: selected.credentialRef,
    protocol: selected.protocol,
    authMode: selected.authMode,
    referenceCount: input.attachments.length,
    operation:
      input.imageEdit?.nativeMask || input.imageOperation === "inpaint"
        ? ("inpaint" as const)
        : undefined,
    localEdit: Boolean(input.imageEdit),
    outputCount: input.outputCount ?? 1,
    kind: input.kind,
    model: input.model,
  };
  assertSubmissionConnection(binding);
  if (input.imageCapability)
    return assertImageCapabilityConnection(selected, binding);
  if (!(await hasConnectionCredentials(selected)))
    throw new ImageTaskCommandError(
      "选择的连接缺少密钥，请配置后重试。",
      true,
      selected,
    );
  return withValidSize(input, assertSubmissionConnection(binding));
}
