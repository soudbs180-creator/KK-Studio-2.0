import type { AssetPort } from "../../../packages/creation-contracts/index.ts";
import {
  computeGridSplitCells,
  type GridSplitImageOptions,
} from "./gridSplit.ts";
import { openGridRaster, type OpenGridRaster } from "./gridRaster.ts";

/** The draft sheet stays in the archive; the receipt binds each new PNG to its slot. */
export async function archiveGridSplit(
  assets: AssetPort,
  sheetId: string,
  layout: Pick<GridSplitImageOptions, "outerMarginPx" | "gutterPx"> & {
    rows: 2 | 3;
  },
  signal?: AbortSignal,
  open: OpenGridRaster = openGridRaster,
) {
  if (layout.rows !== 2 && layout.rows !== 3)
    throw new Error("宫格草稿必须为 2 行或 3 行。");
  signal?.throwIfAborted();
  const sheet = await assets.read(sheetId);
  signal?.throwIfAborted();
  if (
    !sheet ||
    sheet.assetId !== sheetId ||
    !sheet.preview.startsWith("data:image/") ||
    !sheet.mime.startsWith("image/")
  )
    throw new Error("宫格草稿原件缺失或与归档身份不符。");

  const original = await open(sheet.preview, signal);
  try {
    const { cells } = computeGridSplitCells({
      width: original.width,
      height: original.height,
      rows: layout.rows,
      cols: 3,
      maxCells: 9,
      outerMarginPx: layout.outerMarginPx,
      gutterPx: layout.gutterPx,
      derivedFromAssetId: sheetId,
    });
    const receipt = [];
    for (const { crop, lineage } of cells) {
      signal?.throwIfAborted();
      const source = await original.slice(crop);
      signal?.throwIfAborted();
      if (!source.startsWith("data:image/png;base64,"))
        throw new Error(`切片 ${lineage.label} 无法编码为 PNG。`);
      const archived = await assets.write({
        source,
        sourceKind: sheet.source,
        isAiGenerated: sheet.isAiGenerated,
        parentId: sheetId,
        tags: ["宫格切片"],
      });
      signal?.throwIfAborted();
      receipt.push({ assetId: archived.assetId, lineage });
    }
    return receipt;
  } finally {
    original.close();
  }
}
