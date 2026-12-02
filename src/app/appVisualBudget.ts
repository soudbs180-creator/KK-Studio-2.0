import { invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import type { ProviderConnection } from "../domain/providerConnections.ts";
import { isAllowedProviderUrl } from "../domain/providerUrl.ts";
import type { StagePlan } from "../domain/stagePlan.ts";
import { visualPlanBudget } from "../domain/visualPlanBudget.ts";
import { evaluateBudgetGate } from "../features/agent-dispatch/index.ts";
import type { CreationProject } from "../features/creation/index.ts";
import { confirmAction } from "../runtime/confirmAction.ts";

const publicHosts = new Set(["api.12ai.org", "cdn.12ai.org", "new.12ai.org"]);
const rateSchema = z.object({
  model_name: z.string(),
  quota_type: z.number(),
  model_price: z.number().nonnegative(),
  enable_groups: z.array(z.string()).min(1),
});
const payloadSchema = z.object({
  success: z.literal(true),
  data: z.array(z.unknown()),
  group_ratio: z.record(z.string(), z.unknown()),
});

export function catalogCost(payload: unknown, model: string, units: number) {
  const catalog = payloadSchema.safeParse(payload);
  if (!catalog.success || !Number.isInteger(units) || units < 1)
    return undefined;
  const matches = catalog.data.data.filter(
    (row) =>
      row &&
      typeof row === "object" &&
      "model_name" in row &&
      row.model_name === model,
  );
  if (matches.length !== 1) return undefined;
  const row = rateSchema.safeParse(matches[0]);
  if (!row.success || row.data.quota_type !== 1 || row.data.model_price <= 0)
    return undefined;
  const ratios = row.data.enable_groups.map((group) => {
    const ratio = Object.hasOwn(catalog.data.group_ratio, group)
      ? catalog.data.group_ratio[group]
      : undefined;
    return typeof ratio === "number" && Number.isFinite(ratio) && ratio > 0
      ? ratio
      : undefined;
  });
  const maximum = Math.max(0, ...ratios.filter((ratio) => ratio !== undefined));
  const amount = row.data.model_price * maximum * units;
  if (!(amount > 0 && amount <= 1_000_000_000)) return undefined;
  return { amount, complete: ratios.every((ratio) => ratio !== undefined) };
}

function readCatalog(
  connection: ProviderConnection,
  signal: AbortSignal,
): Promise<unknown> | undefined {
  if (
    !connection.baseUrl ||
    !isAllowedProviderUrl(connection.baseUrl) ||
    connection.kind === "local_comfyui"
  )
    return;
  const base = new URL(connection.baseUrl);
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname);
  const supported =
    publicHosts.has(base.hostname) && base.protocol === "https:" && !base.port;
  if (
    (!supported && !loopback) ||
    !/^\/v1\/?$/.test(base.pathname) ||
    base.username ||
    base.password ||
    base.search ||
    base.hash
  )
    return;
  if (supported && isTauri())
    return invoke("provider_public_pricing", { host: base.hostname });
  return fetch(new URL("/api/pricing", base), {
    signal: AbortSignal.any([signal, AbortSignal.timeout(6500)]),
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
  }).then((response) => (response.ok ? response.json() : undefined));
}

interface BillableWork {
  id: string;
  model: string;
  units: number;
  connection: ProviderConnection;
}

export const visualUsd = (value: number) =>
  `${new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 8 }).format(value)} USD`;

export async function authorizeVisualBudget({
  title,
  summary,
  plan,
  project,
  works,
  signal,
  linkedTaskIds,
  enforceLimit,
}: {
  title: string;
  summary: string;
  plan: StagePlan;
  project: CreationProject;
  works: readonly BillableWork[];
  signal: AbortSignal;
  linkedTaskIds?: readonly string[];
  enforceLimit?: boolean;
}) {
  signal.throwIfAborted();
  const requests = new Map<string, Promise<unknown>>();
  const rows = await Promise.all(
    works.map(async (work) => {
      let request = requests.get(work.connection.id);
      if (!request) {
        request = (
          readCatalog(work.connection, signal) ?? Promise.resolve(undefined)
        ).catch(() => undefined);
        requests.set(work.connection.id, request);
      }
      return {
        ...work,
        rate: catalogCost(await request, work.model, work.units),
      };
    }),
  );
  signal.throwIfAborted();
  const quotes = new Map(
    rows.flatMap((row) =>
      row.rate?.complete ? [[row.id, row.rate.amount] as const] : [],
    ),
  );
  const missing = rows.length - quotes.size;
  const estimate = [...quotes.values()].reduce((sum, price) => sum + price, 0);
  const before = visualPlanBudget(plan, project.tasks, linkedTaskIds);
  const limit = plan.visual?.proposal.budgetAndFallback.maxEstimatedCostUsd;
  const gate = evaluateBudgetGate({
    budgetClass: "paid",
    budget: { limit, spent: before.accountedUsd },
    estimatedCost: estimate,
  });
  if (
    enforceLimit &&
    works.length &&
    (missing || before.unknown || gate.needsConfirmation)
  )
    throw new Error(
      missing || before.unknown
        ? "方向草稿需先取得可核对的供应商报价和累计费用，任务未发送。"
        : `方向草稿预计 ${visualUsd(estimate)}，超出剩余 ${visualUsd(gate.remaining)}。任务未发送。`,
    );
  const several = rows.length > 5 ? rows.slice(0, 5) : rows;
  const priceLines = several.map(
    ({ model, connection, rate }) =>
      `${connection.displayName} · ${model} · ${rate ? `${rate.complete ? "目录估算" : "公开目录参考，部分账号分组缺价"} ${visualUsd(rate.amount)}` : "未取得报价"}`,
  );
  const unknown =
    missing || before.unknown ? "部分费用未提供可核对的报价或账单。" : "";
  const over =
    gate.needsConfirmation && limit !== undefined
      ? "预计超过剩余预算或预算为零。"
      : "";
  const caution = `${unknown}${over}确认后仅授权本次请求。`;
  const quotedAt = Date.now();
  const accepted = await confirmAction(
    [
      title,
      summary,
      ...priceLines,
      rows.length > several.length
        ? `另有 ${rows.length - several.length} 项计入下方合计`
        : "",
      `已入账 ${visualUsd(before.actualUsd)} · 待核对估算 ${visualUsd(before.reservedUsd)}${before.unknown ? ` · ${before.unknown} 笔费用未知` : ""}`,
      `本次${missing ? "已知部分" : ""}估算 ${quotes.size ? visualUsd(estimate) : "未知"} · 方案上限：${limit === undefined ? "未设置" : `${limit} USD`}`,
      limit === undefined
        ? ""
        : `按已知金额计算，剩余 ${visualUsd(gate.remaining)}`,
      caution,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  signal.throwIfAborted();
  if (!accepted) return false as const;
  const accountedLimit = Math.max(before.accountedUsd + estimate, limit ?? 0);
  return {
    quotes,
    validate(
      current: CreationProject,
      currentPlan: StagePlan,
      workId: string,
      reserved = false,
    ) {
      signal.throwIfAborted();
      if (quotes.has(workId) && Date.now() - quotedAt > 10 * 60_000)
        throw new Error("供应商估算已过期，请重新核对预算。");
      const live = visualPlanBudget(currentPlan, current.tasks, linkedTaskIds);
      const next =
        live.accountedUsd + (reserved ? 0 : (quotes.get(workId) ?? 0));
      const tolerance = Number.EPSILON * Math.max(1, next, accountedLimit);
      if (
        next > accountedLimit + tolerance ||
        (!missing && !before.unknown && live.unknown)
      )
        throw new Error("累计费用已变化，请重新核对预算后继续。");
    },
  };
}
