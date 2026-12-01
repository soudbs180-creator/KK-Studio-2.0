import { extractProductIdentityDigest } from "../../packages/creation-contracts/index.ts";
import {
  activeChat,
  createDefaultChat,
  projectChatView,
} from "./creationModel.ts";
import type { CreationProject } from "./creationTypes.ts";
import {
  buildCleanCreativeBranchSeed,
  evaluateConversationContamination,
} from "./contextFirewall.ts";
import {
  latestProductProfiles,
  projectVisualReferences,
} from "./projectVisualInputs.ts";

export function needsCleanCreativeBranch(project: CreationProject) {
  const turns = activeChat(project)?.messages ?? project.messages;
  return evaluateConversationContamination(
    turns.flatMap((turn) =>
      turn.role === "user" ? [{ role: turn.role, text: turn.content }] : [],
    ),
  ).contaminated;
}

export function createCleanCreativeBranch(
  project: CreationProject,
): CreationProject {
  const source = activeChat(project);
  if (!source || !needsCleanCreativeBranch(project))
    throw new Error("当前对话没有连续纠错记录。");
  const references = projectVisualReferences(project);
  const assets = [
    ...new Set([
      ...references.map((ref) => ref.assetId),
      ...(source.draft.attachments ?? []).flatMap((file) =>
        file.assetId ? [file.assetId] : [],
      ),
      ...project.attachments.flatMap((file) =>
        file.assetId ? [file.assetId] : [],
      ),
    ]),
  ];
  const facts = latestProductProfiles(project)
    .filter((profile) => assets.includes(profile.canonicalAssetId))
    .map((profile) => extractProductIdentityDigest(profile));
  const seed = buildCleanCreativeBranchSeed({
    originalRequirements:
      source.messages.find((turn) => turn.role === "user")?.content ??
      project.prompt,
    confirmedDecisions: [],
    productFacts: facts,
    referenceAssetIds: assets,
  });
  const chat = createDefaultChat(crypto.randomUUID(), "纯净创作");
  chat.mainAgent = source.mainAgent;
  chat.originChatId = source.id;
  chat.modelAllowlist = [...source.modelAllowlist];
  chat.draft = {
    ...chat.draft,
    model: source.draft.model,
    modelSelection: source.draft.modelSelection,
    providerConnectionId: source.draft.providerConnectionId,
    conversationChannel: source.draft.conversationChannel,
    prompt: seed.cleanPromptSeed,
    text: seed.cleanPromptSeed,
    creativeContextMode: seed.branchMode,
    privacyMode: source.draft.privacyMode,
    attachments: source.draft.attachments ?? [],
  };
  return projectChatView({
    ...project,
    activeChatId: chat.id,
    updatedAt: chat.updatedAt,
    chats: { ...project.chats, [chat.id]: chat },
    visualInputs: project.visualInputs && {
      ...project.visualInputs,
      referencesByChat: {
        ...project.visualInputs.referencesByChat,
        [chat.id]: references,
      },
    },
  });
}
