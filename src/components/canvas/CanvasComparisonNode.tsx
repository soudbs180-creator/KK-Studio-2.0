import { useState } from "react";
import {
  canvasComparisonImage,
  type CanvasCollectionItem,
} from "../../domain/canvasItems";
import {
  comparisonPortOffset,
  type CanvasConnection,
} from "../../domain/canvasGraph";
import { ImageComparisonPair } from "../compare/ImageComparisonStage";
import "../../styles/canvas-comparison-node.css";

export default function CanvasComparisonNode({
  item,
  items,
  edges,
  onConnect,
  onDisconnect,
}: {
  item: CanvasCollectionItem;
  items: CanvasCollectionItem[];
  edges: CanvasConnection[];
  onConnect: (
    source: string,
    target: string,
    kind: "reference",
    input: "A" | "B",
  ) => void;
  onDisconnect: (id: string) => void;
}) {
  const [closed, setClosed] = useState(false);
  const inputs = edges.filter(
    (edge) => edge.target === item.id && edge.compareInput,
  );
  const imageFor = (input: "A" | "B") =>
    items.find(
      ({ id }) =>
        id === inputs.find((edge) => edge.compareInput === input)?.source,
    );
  const first = canvasComparisonImage(imageFor("A"));
  const second = canvasComparisonImage(imageFor("B"));
  const ready = Boolean(first && second);
  const locked = Boolean(item.canvasPresentation?.locked);
  return (
    <section
      className="canvas-comparison-node"
      data-pencil-node="wMv2j"
      aria-label="A/B 图片对比"
    >
      <header>
        <strong>图片对比</strong>
        <span aria-hidden="true">A ↔ B</span>
      </header>
      <div className="canvas-comparison-preview">
        {first && second && !closed ? (
          <ImageComparisonPair
            key={inputs.map(({ id }) => id).join(",")}
            first={first}
            second={second}
            pencilNode="vm0CP"
          />
        ) : (
          <div className="canvas-comparison-empty" role="status">
            {ready
              ? "对比预览已收起"
              : first || second
                ? "接入第二张图片"
                : "接入 A 和 B 图片"}
          </div>
        )}
        <div
          className="canvas-comparison-inputs"
          onPointerDown={(event) => event.stopPropagation()}
        >
          {(["A", "B"] as const).map((input) => {
            const edge = inputs.find(
              (candidate) => candidate.compareInput === input,
            );
            const current = imageFor(input);
            const label = input === "A" ? "A 原图" : "B 结果";
            const choices = edge
              ? current
                ? [current]
                : []
              : items.filter(
                  (candidate) =>
                    canvasComparisonImage(candidate) &&
                    !inputs.some(({ source }) => source === candidate.id),
                );
            return (
              <select
                key={input}
                aria-label={label}
                data-compare-input={input}
                title={
                  edge ? `${label} · ${current?.title ?? "图片不可用"}` : label
                }
                value={current?.id ?? ""}
                disabled={locked}
                onChange={(event) => {
                  const source = event.target.value;
                  if (source) {
                    onConnect(source, item.id, "reference", input);
                    setClosed(false);
                  } else if (edge) {
                    onDisconnect(edge.id);
                    setClosed(false);
                  }
                }}
              >
                <option value="">{edge ? `断开 ${label}` : label}</option>
                {choices.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {edge ? `${label} · ${candidate.title}` : candidate.title}
                  </option>
                ))}
              </select>
            );
          })}
        </div>
      </div>
      {(["A", "B"] as const).map((input) => (
        <span
          key={input}
          className="canvas-comparison-port"
          data-compare-input={input}
          aria-hidden="true"
          title={`${input} 输入`}
          style={{ top: `${comparisonPortOffset(input) * 100}%` }}
        >
          {input}
        </span>
      ))}
      <footer>
        <span>{ready ? "双图已连接" : "等待连接"}</span>
        {ready && (
          <button
            className="ui-button"
            type="button"
            onClick={() => setClosed(!closed)}
          >
            {closed ? "打开对比" : "结束对比"}
          </button>
        )}
      </footer>
    </section>
  );
}
