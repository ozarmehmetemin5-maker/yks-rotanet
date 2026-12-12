import { z } from "zod";

const ids = z.array(z.string().uuid()).max(5000).default([]);
export const archiveSchema = z.object({
  format: z.literal("sorukampus-arsiv"),
  version: z.literal(1),
  liked_question_ids: ids,
  saved_question_ids: ids,
  collections: z.array(z.object({
    name: z.string().trim().min(1).max(60),
    question_ids: ids,
  })).max(200).default([]),
});
export type RestoreArchive = z.infer<typeof archiveSchema>;

export function parseArchive(text: string): RestoreArchive {
  try {
    return archiveSchema.parse(JSON.parse(text));
  } catch {
    throw new Error("Geçerli bir SoruKampüs sürüm 1 JSON yedeği seçmelisin.");
  }
}

export function archiveIds(archive: RestoreArchive): string[] {
  return [...new Set([...archive.liked_question_ids, ...archive.saved_question_ids, ...archive.collections.flatMap((c) => c.question_ids)])];
}

export function availableIds(ids: string[], available: Set<string>): string[] {
  return [...new Set(ids)].filter((id) => available.has(id));
}