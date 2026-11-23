import { useEffect, useRef, useState } from "react";
import type { CanvasCollectionItem } from "../domain/canvasItems.ts";
import type { ProviderConnection } from "../domain/providerConnections.ts";
import {
  diagnoseReplacementReference,
  referenceReplacementMask,
  type ReferenceDiagnosis,
} from "../features/agent/index.ts";

type Row = {
  source: CanvasCollectionItem;
  status: "analyzing" | "ready" | "failed" | "cancelled" | "skipped";
  diagnosis?: ReferenceDiagnosis;
  confirmed?: boolean;
  error?: string;
};

export function useReferenceReplacementAnalysis(
  sources: CanvasCollectionItem[],
  selected: string[],
  vision?: ProviderConnection,
) {
  const [rows, setRows] = useState<Row[]>([]);
  const analysis = useRef<AbortController | null>(null);
  const analyzing = rows.some((row) => row.status === "analyzing");
  useEffect(
    () => () => {
      analysis.current?.abort();
      analysis.current = null;
    },
    [],
  );
  function reset() {
    analysis.current?.abort();
    analysis.current = null;
    setRows([]);
  }

  async function analyze(ids: readonly string[]) {
    if (!vision || !ids.length || analysis.current) return;
    const originals = sources.filter((source) => ids.includes(source.id));
    const controller = new AbortController();
    analysis.current = controller;
    function replace(row: Row) {
      if (analysis.current !== controller) return;
      setRows((prev) =>
        prev.map((item) => (item.source.id === row.source.id ? row : item)),
      );
    }
    setRows((prev) =>
      sources.flatMap((source) => {
        if (!selected.includes(source.id)) return [];
        if (ids.includes(source.id))
          return [{ source, status: "analyzing" as const }];
        return prev.filter((row) => row.source.id === source.id);
      }),
    );
    try {
      for (const source of originals) {
        if (controller.signal.aborted) break;
        try {
          const diagnosis = await diagnoseReplacementReference(
            source,
            vision,
            AbortSignal.any([controller.signal, AbortSignal.timeout(60_000)]),
          );
          const usable =
            diagnosis.subject && diagnosis.report.verdict !== "rejected";
          replace({ source, diagnosis, status: usable ? "ready" : "skipped" });
        } catch (error) {
          replace({
            source,
            status: "failed",
            error:
              error instanceof Error ? error.message : "分析失败，请重试。",
          });
        }
      }
    } finally {
      if (analysis.current === controller) analysis.current = null;
    }
  }

  function cancelAnalysis() {
    analysis.current?.abort();
    analysis.current = null;
    setRows((prev) =>
      prev.map((row) =>
        row.status === "analyzing" ? { ...row, status: "cancelled" } : row,
      ),
    );
  }

  function updateDiagnosis(row: Row, diagnosis: ReferenceDiagnosis) {
    setRows((prev) =>
      prev.map((current) =>
        current.source.id === row.source.id
          ? {
              ...current,
              diagnosis,
              confirmed: false,
              error: undefined,
            }
          : current,
      ),
    );
  }

  function confirm(row: Row, checked: boolean) {
    let error: string | undefined;
    try {
      if (checked) referenceReplacementMask(row.diagnosis!);
    } catch (failure) {
      error = failure instanceof Error ? failure.message : "保护区无效。";
    }
    setRows((prev) =>
      prev.map((current) =>
        current.source.id === row.source.id
          ? {
              ...current,
              confirmed: checked && !error,
              error,
            }
          : current,
      ),
    );
  }

  return {
    rows,
    analyzing,
    analyze,
    cancelAnalysis,
    reset,
    confirm,
    updateDiagnosis,
  };
}
