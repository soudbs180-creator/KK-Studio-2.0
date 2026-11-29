import { z } from "zod";
import type { VisualPlan } from "../../packages/creation-contracts/index.ts";
import type { CanvasCollectionItem } from "../domain/canvasItems.ts";
import { calculateAdaptiveResize } from "../domain/mediaAlpha.ts";
import {
  hashPrompt,
  storeGeneratedAsset,
  type CreationProject,
} from "../features/creation/index.ts";
import { decodeImage } from "../features/image-edit/index.ts";

export const visualGuideArchiveInput = z.strictObject({
  planId: z.string().min(1).max(120),
  expectedRevision: z.number().int().nonnegative(),
});

export type SaveVisualGuide = (
  project: CreationProject,
  item: CanvasCollectionItem,
) => Promise<void>;

export async function archiveVisualGuide(
  { planId, expectedRevision }: z.infer<typeof visualGuideArchiveInput>,
  options: {
    getProject(): CreationProject | undefined;
    isWritable(): boolean;
    compile(plan: VisualPlan): Promise<string>;
    save: SaveVisualGuide;
    signal: AbortSignal;
  },
) {
  const bound = options.getProject();
  function current() {
    options.signal.throwIfAborted();
    const project = options.getProject();
    if (
      !project?.activeChatId ||
      project.id !== bound?.id ||
      project.activeChatId !== bound.activeChatId ||
      !options.isWritable()
    )
      throw new Error("画布对话已切换或不可写。");
    const plan = project.stagePlans?.find(({ id }) => id === planId);
    const visual = plan?.visual;
    if (
      visual?.chatId !== project.activeChatId ||
      visual.takenOverAt !== undefined ||
      plan?.revision !== expectedRevision
    )
      throw new Error("方案不在当前对话或修订已变化，请重新读取。");
    if (
      !visual.proposal.toolAndModelRouting.selectedSkillIds.includes(
        "visual.svg-composition-control",
      )
    )
      throw new Error("当前方案未选择构图示意技能。");
    return { project, proposal: visual.proposal };
  }

  const { proposal } = current();
  const svg = await options.compile(proposal);
  current();
  const { width, height } = calculateAdaptiveResize(
    proposal.outputSpec.width,
    proposal.outputSpec.height,
    2048,
  );
  const root = new DOMParser().parseFromString(
    svg,
    "image/svg+xml",
  ).documentElement;
  if (root.localName !== "svg") throw new Error("构图示意无法读取。");
  root.setAttribute("width", String(Math.max(1, width)));
  root.setAttribute("height", String(Math.max(1, height)));
  const canvas = await decodeImage(
    `data:image/svg+xml,${encodeURIComponent(root.outerHTML)}`,
    options.signal,
  );
  const digest = await hashPrompt(
    JSON.stringify([bound?.id, bound?.activeChatId, planId, svg]),
  );
  if (!digest) throw new Error("无法建立构图示意的素材标识。");
  const id = `kvis-guide-${digest}`;
  current();
  const asset = await storeGeneratedAsset({
    source: canvas.toDataURL("image/png"),
    sourceKind: "upload",
    isAiGenerated: false,
    tags: ["KVIS 构图示意"],
    signal: options.signal,
  });
  const { project } = current();
  const previous = project.items.find((item) => item.id === id);
  if (
    previous &&
    (previous.kind !== "image" || previous.assetId !== asset.assetId)
  )
    throw new Error("构图示意卡片已被修改，请保留原卡后另存。");
  await options.save(
    project,
    previous ?? {
      id,
      kind: "image",
      title: "构图示意",
      description: proposal.visualDirection.headlineConcept,
      assetId: asset.assetId,
      preview: asset.preview,
      referenceOnly: true,
      mediaWidth: canvas.width,
      mediaHeight: canvas.height,
    },
  );
  return {
    nodeId: id,
    assetId: asset.assetId,
    width: canvas.width,
    height: canvas.height,
  };
}
