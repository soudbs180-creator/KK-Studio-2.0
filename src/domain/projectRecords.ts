import { z } from "zod";

export const recordId = z.string().trim().min(1).max(160);
export const recordRevision = z.number().int().positive().safe();
export const recordName = z.string().trim().min(1).max(240);
export const documentText = z
  .string()
  .max(2097152)
  .refine(
    (s) => new TextEncoder().encode(s).length <= 2097152,
    "文档超过 2 MiB。",
  );
export const recordAttributes = z.record(
  z.string().min(1).max(80),
  z.string().max(512),
);
const member = z.strictObject({
  id: recordId,
  role: recordName,
  resourceId: recordId.optional(),
  versionId: recordId.optional(),
  clientMemberKey: recordId,
});
export const compositionVersion = z.strictObject({
  revision: recordRevision,
  name: recordName,
  typeId: recordName,
  description: z.string().max(2048),
  attributes: recordAttributes,
  members: z.array(member).max(2000),
  lifecycle: z.enum(["active", "archived", "deleted"]),
  position: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});
export const documentVersion = z.strictObject({
  id: recordId,
  revision: recordRevision,
  format: z.string().min(1).max(16),
  content: documentText,
  createdAt: z.number().int().nonnegative(),
  requestId: recordId,
  fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
});
export const projectRecordsSchema = z.strictObject({
  documents: z
    .array(
      z.strictObject({
        id: recordId,
        name: recordName,
        description: z.string().max(2048),
        currentVersionId: recordId,
        revision: recordRevision,
        versions: z.array(documentVersion).min(1).max(1000),
      }),
    )
    .max(2000),
  compositions: z
    .array(
      z.strictObject({
        id: recordId,
        versions: z.array(compositionVersion).min(1).max(2000),
      }),
    )
    .max(2000),
});
export type ProjectRecords = z.infer<typeof projectRecordsSchema>;
export type Composition = ProjectRecords["compositions"][number];
export type CompositionVersion = z.infer<typeof compositionVersion>;
export type ProjectDocument = ProjectRecords["documents"][number];
export function emptyProjectRecords(): ProjectRecords {
  return { documents: [], compositions: [] };
}
