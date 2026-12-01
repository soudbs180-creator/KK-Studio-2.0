import { useState } from "react";
import {
  ASSET_OVERALL_RATINGS,
  ASSET_EVALUATION_DIMENSIONS,
  DIMENSION_RATINGS,
  type AssetDimensionRating,
  type AssetOverallRating,
  referenceAestheticAnalysisSchema,
} from "../../../packages/creation-contracts/index.ts";
import type { AssetReview } from "../../domain/assets.ts";

const overallLabels = [
  "未评价",
  "喜欢",
  "优秀范例",
  "部分优秀",
  "不喜欢",
  "反面范例",
];
const dimensionLabels = [
  "构图",
  "色彩",
  "材质",
  "光照",
  "排版",
  "产品结构",
  "交互",
  "卖点表达",
];
const ratingLabels = ["优秀", "可接受", "有缺陷", "反面范例"];

export function AssetEvaluationEditor({
  assetId,
  previous,
  save,
}: {
  assetId: string;
  previous?: AssetReview;
  save: (
    review: AssetReview,
    expected?: string,
  ) => Promise<{ savedId: string; message: string }>;
}) {
  const [overall, setOverall] = useState<AssetOverallRating>(
    previous?.evaluation.overallRating ?? "unrated",
  );
  const [dimensions, setDimensions] = useState<AssetDimensionRating[]>(
    previous?.evaluation.dimensions ?? [],
  );
  const [analysis, setAnalysis] = useState(
    previous?.analysis ? JSON.stringify(previous.analysis, null, 2) : "",
  );
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [expected, setExpected] = useState(previous?.evaluation.evaluationId);
  async function submit() {
    if (busy) return;
    setBusy(true);
    try {
      const evaluationId = crypto.randomUUID();
      const review = {
        evaluation: {
          assetId,
          evaluationId,
          overallRating: overall,
          dimensions,
          confirmedByUser: true,
          failureReasons: [],
          evaluatedAt: new Date().toISOString(),
        },
        analysis: analysis.trim()
          ? referenceAestheticAnalysisSchema.parse(JSON.parse(analysis))
          : undefined,
      };
      const result = await save(review, expected);
      setExpected(result.savedId);
      setStatus(result.message);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "评价保存失败。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>作品评价</summary>
      <fieldset disabled={busy}>
        <label>
          总体评价
          <select
            value={overall}
            onChange={(event) =>
              setOverall(event.target.value as AssetOverallRating)
            }
          >
            {ASSET_OVERALL_RATINGS.map((value, i) => (
              <option key={value} value={value}>
                {overallLabels[i]}
              </option>
            ))}
          </select>
        </label>
        {ASSET_EVALUATION_DIMENSIONS.map((dimension, i) => {
          const selected = dimensions.find((d) => d.dimension === dimension);
          const replace = (next?: AssetDimensionRating) =>
            setDimensions((current) => [
              ...current.filter((d) => d.dimension !== dimension),
              ...(next ? [next] : []),
            ]);
          return (
            <div key={dimension}>
              <label>
                {dimensionLabels[i]}
                <select
                  value={selected?.rating ?? ""}
                  onChange={(event) => {
                    const rating = DIMENSION_RATINGS.find(
                      (r) => r === event.target.value,
                    );
                    replace(
                      rating ? { ...selected, dimension, rating } : undefined,
                    );
                  }}
                >
                  <option value="">未评价</option>
                  {DIMENSION_RATINGS.map((rating, index) => (
                    <option key={rating} value={rating}>
                      {ratingLabels[index]}
                    </option>
                  ))}
                </select>
              </label>
              {selected && (
                <input
                  aria-label={dimensionLabels[i] + "评价说明"}
                  maxLength={200}
                  value={selected.note ?? ""}
                  placeholder="评价说明"
                  onChange={(event) =>
                    replace({
                      ...selected,
                      note: event.target.value || undefined,
                    })
                  }
                />
              )}
            </div>
          );
        })}
        <details>
          <summary>已有视觉分析</summary>
          <textarea
            aria-label="视觉分析 JSON"
            value={analysis}
            onChange={(event) => setAnalysis(event.target.value)}
          />
        </details>
        <button
          type="button"
          data-kk-action="asset.save-evaluation"
          onClick={() => void submit()}
        >
          保存评价
        </button>
      </fieldset>
      {status && <p role="status">{status}</p>}
    </details>
  );
}
