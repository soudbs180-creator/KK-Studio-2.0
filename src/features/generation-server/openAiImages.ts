import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { providerConnectionSchema } from "../../domain/providerConnections.ts";
import { PlatformError } from "./types.ts";
import type { GenerationRepository } from "./repository.ts";

function routes(repository: GenerationRepository, owner: string) {
  return repository.db
    .prepare(
      "SELECT c.metadata_json FROM gateway_connections c JOIN connection_acl a ON a.connection_id=c.id WHERE a.owner_id=? AND c.state IN ('active','degraded')",
    )
    .all(owner)
    .map((row) =>
      providerConnectionSchema.parse(JSON.parse(String(row.metadata_json))),
    )
    .filter(
      (conn) =>
        conn.model &&
        (conn.kind === "user_byok" || conn.kind === "managed_api") &&
        conn.capabilities.modalities.includes("image") &&
        conn.capabilities.operations.includes("generate"),
    );
}
export function imageModels(repository: GenerationRepository, owner: string) {
  return [...new Set(routes(repository, owner).map((conn) => conn.model!))];
}
const inputSchema = z
  .object({
    model: z.string().min(1).max(120),
    prompt: z.string().trim().min(1).max(4000),
    n: z.coerce.number().int().min(1).max(1).optional(),
    response_format: z.literal("b64_json").optional(),
    size: z.literal("auto").optional(),
  })
  .strict();

export async function imageCompletion(o: {
  repository: GenerationRepository;
  owner: string;
  edit: boolean;
  contentType: string;
  body: Buffer;
  key: string | string[] | undefined;
  closed: () => boolean;
  accepted: (id: string) => void;
  readAsset: (id: string) => Promise<Buffer>;
}) {
  let raw: unknown;
  const attachments = [];
  if (o.edit) {
    if (!o.contentType.toLowerCase().startsWith("multipart/form-data"))
      throw new PlatformError("IMAGE_MULTIPART_REQUIRED", 415);
    const form = await new Response(new Uint8Array(o.body), {
      headers: { "Content-Type": o.contentType },
    })
      .formData()
      .catch(() => {
        throw new PlatformError("INVALID_MULTIPART");
      });
    const fields: Record<string, string> = Object.create(null);
    for (const [name, value] of form) {
      if (name === "image" || name === "image[]") {
        if (
          typeof value === "string" ||
          !["image/png", "image/jpeg", "image/webp"].includes(value.type) ||
          !value.size ||
          value.size > 10485760 ||
          attachments.length >= 10
        )
          throw new PlatformError("INVALID_IMAGE_ATTACHMENT");
        attachments.push({
          id: "reference-" + attachments.length,
          name: value.name,
          mime: value.type,
          size: value.size,
          dataUrl:
            "data:" +
            value.type +
            ";base64," +
            Buffer.from(await value.arrayBuffer()).toString("base64"),
        });
      } else {
        if (typeof value !== "string" || Object.hasOwn(fields, name))
          throw new PlatformError("INVALID_IMAGE_OPTION");
        fields[name] = value;
      }
    }
    if (!attachments.length) throw new PlatformError("IMAGE_REQUIRED");
    raw = fields;
  } else {
    if (!o.contentType.toLowerCase().startsWith("application/json"))
      throw new PlatformError("IMAGE_JSON_REQUIRED", 415);
    try {
      raw = JSON.parse(o.body.toString("utf8"));
    } catch {
      throw new PlatformError("INVALID_IMAGE_JSON");
    }
  }
  const input = inputSchema.parse(raw);
  const matches = routes(o.repository, o.owner).filter(
    (conn) =>
      conn.model === input.model &&
      (!o.edit || conn.capabilities.operations.includes("edit")),
  );
  if (!matches.length)
    throw new PlatformError("IMAGE_MODEL_NOT_CONFIGURED", 404);
  if (matches.length !== 1)
    throw new PlatformError("AMBIGUOUS_IMAGE_CONNECTION", 409);
  const conn = matches[0];
  const key = o.key ?? randomUUID();
  if (typeof key !== "string" || !key.trim() || key.length > 180)
    throw new PlatformError("INVALID_IDEMPOTENCY_KEY");
  const job = o.repository.submit(o.owner, {
    connectionId: conn.id,
    idempotencyKey: key,
    model: input.model,
    prompt: input.prompt,
    requestedOutputs: 1,
    attachments,
    privacyMode: conn.kind === "managed_api" ? "platform_backed" : "byok_local",
  });
  o.accepted(job.id);
  const deadline = Date.now() + 120000;
  while (!o.closed()) {
    const output = o.repository.publicJob(o.owner, job.id).outputs[0];
    if (output?.assetId && output.status === "succeeded") {
      const bytes = await o.readAsset(output.assetId);
      return {
        created: Math.floor(Date.now() / 1000),
        data: [{ b64_json: bytes.toString("base64") }],
        kk_meta: { jobId: job.id },
      };
    }
    if (
      output &&
      [
        "failed",
        "cancelled",
        "dead_letter",
        "quarantined",
        "manual_review",
      ].includes(output.status)
    )
      throw new PlatformError("IMAGE_" + output.status.toUpperCase(), 502);
    if (Date.now() >= deadline)
      throw new PlatformError("IMAGE_JOB_STILL_RUNNING", 504);
    await delay(250);
  }
  throw new PlatformError("CLIENT_DISCONNECTED", 499);
}
