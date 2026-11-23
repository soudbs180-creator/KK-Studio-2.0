import { z } from "zod";
import { voiceIdSchema } from "../../packages/creation-contracts/media.ts";

export const voiceCatalogSchema = z
  .array(
    z.object({
      id: voiceIdSchema,
      name: z.string().trim().min(1).max(120),
      languages: z.array(z.string().trim().min(1).max(40)).min(1).max(80),
      sampleUrl: z
        .string()
        .max(2048)
        .url()
        .refine((value) => {
          try {
            const u = new URL(value);
            return (
              !u.username &&
              !u.password &&
              !u.search &&
              !u.hash &&
              (u.protocol === "https:" ||
                (u.protocol === "http:" &&
                  ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)))
            );
          } catch {
            return false;
          }
        })
        .optional(),
    }),
  )
  .max(500)
  .refine(
    (items) => new Set(items.map((item) => item.id)).size === items.length,
    "音色 ID 须唯一",
  );
export type CatalogVoice = z.infer<typeof voiceCatalogSchema>[number];
