import { useContext, useEffect, useRef, useState } from "react";
import type { CanvasCollectionItem } from "../../domain/canvasItems.ts";
import { CanvasImageCommandContext } from "../../runtime/canvasCommandRuntime.tsx";
import InlineImageOperation from "./InlineImageOperation.tsx";
import { encodeSlice, GridSplitResults } from "./GridSplitResults.tsx";
import { GridSplitStage } from "./GridSplitStage.tsx";
import {
  computeGridSplitCells,
  splitGridImage,
  type GridSplitImageOptions,
  type GridSplitPlan,
  type GridSplitRectangle,
} from "./gridSplit.ts";
import {
  CropRatioControls,
  constrainCropRatio,
  GridCropCoordinates,
  GridSplitLayoutFields,
  type CropRatio,
} from "./GridSplitFields.tsx";
import { decodeImage } from "./imageProcessing.ts";

type Adjustments = NonNullable<GridSplitImageOptions["adjustments"]>;
type Original = { preview: string; canvas: HTMLCanvasElement };
function message(cause: unknown) {
  return cause instanceof Error ? cause.message : String(cause);
}
function gridPreview(
  original: Original | undefined,
  options: GridSplitImageOptions,
) {
  const size = original && {
    width: original.canvas.width,
    height: original.canvas.height,
  };
  if (!size) return {};
  let base: GridSplitPlan | undefined;
  try {
    base = computeGridSplitCells({
      ...size,
      ...options,
      adjustments: undefined,
    });
    const plan = computeGridSplitCells({ ...size, ...options });
    return { base, plan };
  } catch (cause) {
    return { base, validation: message(cause) };
  }
}
export function GridSplitDialog({
  source,
  onClose,
  cropOnly = false,
}: {
  source: CanvasCollectionItem;
  cropOnly?: boolean;
  onClose: () => void;
}) {
  const read = useContext(CanvasImageCommandContext)?.assets?.read;
  const assetId = source.assetId;
  const load = useRef<AbortController>();
  const splitting = useRef(false);
  const [original, setOriginal] = useState<Original>();
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);
  const [rows, setRows] = useState(2);
  const [spacing, setSpacing] = useState({
    margin: 0,
    horizontal: 0,
    vertical: 0,
  });
  const [selected, setSelected] = useState(1);
  const [ratio, setRatio] = useState<CropRatio>("free");
  const [adjustments, setAdjustments] = useState<Adjustments>({});
  const [results, setResults] = useState<{ index: number; url: string }[]>();

  useEffect(() => {
    const controller = new AbortController();
    load.current = controller;
    setOriginal(undefined);
    setError("");
    void (async () => {
      const asset = assetId && (await read?.(assetId));
      if (!asset) throw new Error("原图归档缺失，请重新导入原件。");
      const canvas = await decodeImage(asset.preview, controller.signal);
      controller.signal.throwIfAborted();
      setOriginal({ preview: asset.preview, canvas });
    })().catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(message(cause));
    });
    return () => controller.abort();
  }, [assetId, read]);
  useEffect(
    () => () => results?.forEach(({ url }) => URL.revokeObjectURL(url)),
    [results],
  );

  const options: GridSplitImageOptions = {
    rows: cropOnly ? 1 : rows,
    cols: cropOnly ? 1 : 3,
    maxCells: cropOnly ? 1 : 9,
    outerMarginPx: spacing.margin,
    gutterPx: { x: spacing.horizontal, y: spacing.vertical },
    derivedFromAssetId: assetId,
    adjustments,
  };
  const { base, plan, validation } = gridPreview(original, options);
  const selectedCrop = adjustments[selected] ?? base?.cells[selected - 1]?.crop;
  function changeCell(index: number, next: GridSplitRectangle, aspect = ratio) {
    const crop =
      cropOnly && original
        ? constrainCropRatio(
            next,
            aspect,
            original.canvas.width,
            original.canvas.height,
          )
        : next;
    setError("");
    const { x, y, width, height } = crop;
    setAdjustments((previous) => ({
      ...previous,
      [index]: { x, y, width, height },
    }));
  }
  function resetGrid() {
    setAdjustments({});
    setSelected(1);
    setError("");
  }
  async function split() {
    const signal = load.current?.signal;
    if (!original || !plan || splitting.current || !signal || signal.aborted)
      return;
    splitting.current = true;
    setRunning(true);
    setError("");
    try {
      const { slices } = splitGridImage(original.canvas, options);
      const outputs = await Promise.all(
        slices.map(async (slice) => ({
          index: slice.lineage.gridIndex,
          blob: await encodeSlice(slice.canvas),
        })),
      );
      signal.throwIfAborted();
      setResults(
        outputs.map(({ index, blob }) => ({
          index,
          url: URL.createObjectURL(blob),
        })),
      );
    } catch (cause) {
      if (!signal.aborted) setError(message(cause));
    } finally {
      splitting.current = false;
      if (!signal.aborted) setRunning(false);
    }
  }

  const title = results ? "宫格切片结果" : "手动宫格切片";
  const content = (
    <>
      {!cropOnly && (
        <header data-pencil-node={results ? "z6UsPQ" : "esl3g"}>
          <h2>{title}</h2>
          <button
            type="button"
            className="kk-button kk-button--tertiary"
            onClick={onClose}
          >
            关闭
          </button>
        </header>
      )}
      {results ? (
        <GridSplitResults
          title={source.title}
          cropOnly={cropOnly}
          results={results}
          onAdjust={() => setResults(undefined)}
          onClose={onClose}
        />
      ) : (
        <>
          {cropOnly && <h3>裁切预览</h3>}
          <p>
            {cropOnly
              ? "拖动四角调整裁切范围，原图保留。"
              : "从归档原图切出 PNG 副本，按从左到右、从上到下编号。"}
          </p>
          <fieldset disabled={!original || running}>
            {!cropOnly && (
              <GridSplitLayoutFields
                rows={rows}
                spacing={spacing}
                onRows={(value) => {
                  setRows(value);
                  resetGrid();
                }}
                onSpacing={(value) => {
                  setSpacing(value);
                  resetGrid();
                }}
              />
            )}
            {original && base && (
              <GridSplitStage
                preview={original.preview}
                plan={plan ?? base}
                adjustments={plan ? undefined : adjustments}
                selected={selected}
                onSelect={setSelected}
                onAdjust={changeCell}
              />
            )}
            {cropOnly && selectedCrop && (
              <CropRatioControls
                value={ratio}
                onChange={(value) => {
                  setRatio(value);
                  changeCell(selected, selectedCrop, value);
                }}
              />
            )}
            {selectedCrop && (
              <GridCropCoordinates
                cropOnly={cropOnly}
                selected={selected}
                selectedCrop={selectedCrop}
                hasAdjustments={Boolean(adjustments[selected])}
                onReset={() => {
                  setAdjustments((previous) => {
                    const adjusted = { ...previous };
                    delete adjusted[selected];
                    return adjusted;
                  });
                  setRatio("free");
                  setError("");
                }}
                keepRatio={ratio !== "free"}
                onChange={(value) => changeCell(selected, value)}
              />
            )}
          </fieldset>
          {validation || error ? (
            <p role="alert">{validation || error}</p>
          ) : (
            <p role="status">
              {running
                ? cropOnly
                  ? "正在裁切…"
                  : "正在切片…"
                : plan
                  ? cropOnly
                    ? `${selectedCrop?.width} × ${selectedCrop?.height}`
                    : `${rows} 行 × 3 列 · 共 ${plan.total} 张，保留原图。`
                  : "正在读取归档原图…"}
            </p>
          )}
          <footer>
            <button
              type="button"
              className="kk-button kk-button--secondary"
              onClick={onClose}
            >
              取消
            </button>
            <button
              type="button"
              className="kk-button kk-button--primary"
              disabled={!plan || running}
              onClick={() => void split()}
            >
              {cropOnly ? "另存副本" : `切出 ${rows * 3} 张`}
            </button>
          </footer>
        </>
      )}
    </>
  );
  return cropOnly ? (
    <section
      className="image-editor-mode-panel manual-grid-modal"
      aria-label="裁切设置"
      data-pencil-node="N7Z49R"
    >
      {content}
    </section>
  ) : (
    <InlineImageOperation
      sourceId={source.id}
      title={title}
      onClose={onClose}
      className="manual-grid-modal"
    >
      {content}
    </InlineImageOperation>
  );
}
