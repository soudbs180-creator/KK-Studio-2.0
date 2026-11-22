import {
  prepareMiniMaxZip,
  type MiniMaxBlocker,
  type MiniMaxTargetVersion,
} from "./minimaxExchangePayload";
import { useEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import type { CreationProject } from "../../domain/creationTypes";

type ExchangeRequest = {
  projectId: string;
  project: ReturnType<typeof prepareMiniMaxZip>["exchange"];
  targetVersion: MiniMaxTargetVersion;
  revision: number;
};

type ExchangeReport = {
  targetVersion: MiniMaxTargetVersion;
  revision: number;
  objects: number;
  edges: number;
  blockers: MiniMaxBlocker[];
  fingerprint: string | null;
};

export default function MiniMaxExchange({
  projects,
  revision,
  getRevision,
  flush,
}: {
  projects: CreationProject[];
  revision: number;
  getRevision: () => number;
  flush: () => Promise<void>;
}) {
  const [id, select] = useState("");
  const [targetVersion, target] = useState<MiniMaxTargetVersion>("4.0.16.169");
  const [busy, setBusy] = useState(false);
  const [message, report] = useState("");
  const [review, setReview] = useState<{
    request: ExchangeRequest;
    report: ExchangeReport;
    source: CreationProject;
  }>();
  const [acknowledgeEdges, acknowledge] = useState(false);
  const candidates = projects.filter((p) => p.trashedAt === undefined);
  const project = candidates.find((p) => p.id === id) ?? candidates[0];
  const current = useRef({ project, revision, targetVersion });
  current.current = { project, revision, targetVersion };
  const inFlight = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  if (!isTauri() || !project) return null;

  const matches = (source: CreationProject, request: ExchangeRequest) =>
    current.current.project === source &&
    current.current.revision === request.revision &&
    getRevision() === request.revision &&
    current.current.targetVersion === request.targetVersion;
  const stale = review && !matches(review.source, review.request);

  async function run(operation: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    report("");
    try {
      await operation();
    } catch (e) {
      if (mounted.current) report(e instanceof Error ? e.message : String(e));
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function inspect(source: CreationProject) {
    void run(async () => {
      setReview(undefined);
      acknowledge(false);
      const draft = prepareMiniMaxZip(source);
      const request = {
        projectId: source.id,
        project: draft.exchange,
        targetVersion,
        revision,
      };
      if (draft.blockers.length) {
        setReview({
          request,
          source,
          report: {
            targetVersion,
            revision,
            objects: draft.exchange.nodes.length,
            edges: draft.exchange.edges.length,
            blockers: draft.blockers,
            fingerprint: null,
          },
        });
        return;
      }
      await flush();
      if (!matches(source, request))
        throw new Error("工程已变化，请重新预检。");
      const result = await invoke<ExchangeReport>(
        "minimax_preflight_exchange",
        request,
      );
      if (mounted.current) setReview({ request, source, report: result });
    });
  }

  function write() {
    const fingerprint = review?.report.fingerprint;
    if (
      !review ||
      stale ||
      !fingerprint ||
      (review.report.edges && !acknowledgeEdges)
    )
      return;
    void run(async () => {
      setReview(undefined);
      const ticket = await invoke<string | null>("minimax_export", {
        ...review.request,
        fingerprint,
        acknowledgeEdges,
      });
      if (!ticket) {
        if (mounted.current) report("已取消导出。");
        return;
      }
      let published = false;
      try {
        if (!mounted.current || !matches(review.source, review.request))
          throw new Error("工程已变化，请重新预检。");
        await flush();
        if (!mounted.current || !matches(review.source, review.request))
          throw new Error("工程已变化，请重新预检。");
        await invoke("minimax_publish_exchange", { ticket });
        published = true;
        if (mounted.current) report("已另存可编辑交换包。");
      } finally {
        if (!published)
          await invoke("minimax_discard_exchange", { ticket }).catch(() => {});
      }
    });
  }

  function share(p: CreationProject) {
    void run(async () => {
      const ids = [
        ...new Set(
          p.items.flatMap((item) => (item.assetId ? [item.assetId] : [])),
        ),
      ];
      const counts = await invoke<[number, number] | null>(
        "minimax_publish_assets",
        { ids },
      );
      if (counts)
        report(`已写入 ${counts[0]} 份素材，复用目录内的 ${counts[1]} 份。`);
    });
  }

  return (
    <details className="minimax-exchange">
      <summary>另存 MiniMax 交换工程</summary>
      <label>
        导出画布{" "}
        <select
          value={project.id}
          disabled={busy}
          onChange={(e) => {
            select(e.target.value);
            setReview(undefined);
            report("");
          }}
        >
          {candidates.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        目标版本{" "}
        <select
          value={targetVersion}
          disabled={busy}
          onChange={(event) => {
            target(event.target.value as MiniMaxTargetVersion);
            setReview(undefined);
            report("");
          }}
        >
          <option value="4.0.16.169">MiniMax 4.0.16.169</option>
          <option value="4.0.15">MiniMax 4.0.15</option>
        </select>
      </label>
      <p>
        V3 可编辑交换包每次导出一张画布，支持已归档图片、Markdown
        和单层分组。多页或完整编辑状态请保存 KK 项目包。
      </p>
      <button
        className="settings-action secondary"
        disabled={busy}
        onClick={() => inspect(project)}
      >
        预检导出
      </button>
      {review && (
        <section aria-label="MiniMax 导出预检">
          <p role="status">
            MiniMax {review.report.targetVersion} · 项目修订{" "}
            {review.report.revision} · {review.report.objects} 个对象 ·{" "}
            {review.report.edges} 条连线
          </p>
          {stale && <p role="status">工程已变化，请重新预检。</p>}
          {review.report.blockers.length > 0 && (
            <ul aria-label="导出阻塞项">
              {review.report.blockers.map(
                ({ id: blockerId, message: reason }, index) => (
                  <li key={index}>
                    {blockerId ? `${blockerId} · ` : ""}
                    {reason}
                  </li>
                ),
              )}
            </ul>
          )}
          {review.report.fingerprint && (
            <>
              {review.report.edges > 0 && (
                <label>
                  <input
                    type="checkbox"
                    checked={acknowledgeEdges}
                    disabled={busy || stale}
                    onChange={(event) => acknowledge(event.target.checked)}
                  />
                  确认按普通连接导出连线，保留两端节点。KK
                  专用关系保存在原工程中。
                </label>
              )}
              <button
                className="settings-action secondary"
                disabled={
                  busy ||
                  stale ||
                  (review.report.edges > 0 && !acknowledgeEdges)
                }
                onClick={write}
              >
                确认另存新 ZIP
              </button>
            </>
          )}
        </section>
      )}
      <button
        className="settings-action secondary"
        disabled={busy || !project.items.some((i) => i.assetId)}
        onClick={() => share(project)}
      >
        将画布原件写入共享目录
      </button>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
