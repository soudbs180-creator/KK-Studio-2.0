import { z } from "zod";
import type { CreationProject } from "../creation/index.ts";

export const PROJECT_TRASH_PAGE_SIZE = 12;
export const trashPageInput = z.strictObject({
  page: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
});

export function paginateProjectTrash<
  T extends Pick<CreationProject, "trashedAt">,
>(projects: readonly T[], input: z.infer<typeof trashPageInput>) {
  const trash = projects.filter((project) => project.trashedAt !== undefined);
  const pageCount = Math.max(
    1,
    Math.ceil(trash.length / PROJECT_TRASH_PAGE_SIZE),
  );
  const page = Math.min(input.page ?? 1, pageCount);
  const offset = (page - 1) * PROJECT_TRASH_PAGE_SIZE;
  return {
    page,
    pageCount,
    total: trash.length,
    items: trash.slice(offset, offset + PROJECT_TRASH_PAGE_SIZE),
  };
}
