import imageCover from "../../design/images/image-import-2.jpg";
import workflowCover from "../../design/images/image-import-7.png";
import videoCover from "../../design/images/image-import.jpg";
import {
  homeDraftForSelection,
  homeModelSelection,
  type ModelSelection,
} from "../domain/modelSelection";
import type { CreationDraft } from "../features/creation/index.ts";

const cards = [
  {
    id: "image",
    node: "zR4RG",
    title: "图片创作",
    description: "探索多比例产品视觉",
    cover: imageCover,
  },
  {
    id: "workflow",
    node: "pHdMk",
    title: "工作流精选",
    description: "发现可复用的节点管道",
    cover: workflowCover,
  },
  {
    id: "video",
    node: "QbR5q",
    title: "视频创作",
    description: "从创作灵感到分镜叙事",
    cover: videoCover,
  },
] as const;

export default function StartUpdates({
  draft,
  onChange,
  onOpen,
}: {
  draft: CreationDraft;
  onChange: (draft: CreationDraft, changes?: Partial<CreationDraft>) => void;
  onOpen: (route: string) => void;
}) {
  function selectCard(id: (typeof cards)[number]["id"]) {
    if (id === "workflow") {
      onOpen("settings/comfy");
      return;
    }
    const previous = homeModelSelection(draft);
    const selection: ModelSelection =
      previous.kind === id
        ? previous
        : {
            source: id === "image" ? "codex" : "api",
            kind: id,
            model: "",
          };
    const next = homeDraftForSelection(draft, selection);
    const {
      kind,
      model,
      modelSelection,
      providerConnectionId,
      imageSize,
      media,
    } = next;
    onChange(next, {
      kind,
      model,
      modelSelection,
      providerConnectionId,
      imageSize,
      media,
    });
    document.getElementById("start-creation-prompt")?.focus();
  }

  return (
    <section
      className="start-release"
      aria-labelledby="start-release-heading"
      data-pencil-node="st9cq"
    >
      <header data-pencil-node="NML32">
        <h2 id="start-release-heading">上新速递</h2>
        <button
          type="button"
          data-kk-action="home.open-updates"
          data-pencil-node="HZJrP"
          onClick={() => onOpen("settings/updates")}
        >
          查看全部更新 →
        </button>
      </header>
      <div className="start-release-grid" data-pencil-node="mtGv4">
        {cards.map(({ id, node, title, description, cover }) => (
          <button
            key={id}
            type="button"
            data-kk-action={`home.open-${id}`}
            data-pencil-node={node}
            onClick={() => selectCard(id)}
          >
            <span className="start-release-copy">
              <strong>{title}</strong>
              <span>{description}</span>
            </span>
            <img src={cover} alt="" loading="lazy" />
          </button>
        ))}
      </div>
    </section>
  );
}
