import { z } from "zod";
import { TRACK_KEYS, TRIAL_COUNT } from "./trials";

const ids = z.array(z.string().uuid()).max(5000).default([]);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const stamp = z.string().datetime({ offset: true });

/** Version 1 holds the lists only; version 2 adds study time, focus sessions and trial exams. */
export const archiveSchema = z.object({
  format: z.literal("sorukampus-arsiv"),
  version: z.union([z.literal(1), z.literal(2)]),
  liked_question_ids: ids,
  saved_question_ids: ids,
  collections: z.array(z.object({
    name: z.string().trim().min(1).max(60),
    question_ids: ids,
  })).max(200).default([]),
  focus_sessions: z.array(z.object({
    id: z.string().uuid(),
    mode: z.enum(["stopwatch", "countdown"]),
    target_minutes: z.number().int().min(1).max(600).nullable().default(null),
    started_at: stamp,
    ended_at: stamp,
    elapsed_seconds: z.number().int().min(0).max(86400),
    focused_seconds: z.number().int().min(0).max(86400),
    distraction_count: z.number().int().min(0).max(10000).default(0),
    events: z.array(z.unknown()).max(200).default([]),
    subject_name: z.string().max(40).default(""),
    subject_color: z.string().max(20).default(""),
  }).refine((s) => s.focused_seconds <= s.elapsed_seconds)).max(2000).default([]),
  study_sessions: z.array(z.object({
    id: z.string().uuid(),
    study_date: day,
    minutes: z.number().int().min(1).max(720),
    source: z.enum(["manual", "focus"]).default("manual"),
    note: z.string().max(120).default(""),
    focus_session_id: z.string().uuid().nullable().default(null),
  })).max(5000).default([]),
  trial_exams: z.array(z.object({
    track: z.enum(TRACK_KEYS),
    position: z.number().int().min(1).max(TRIAL_COUNT),
    publisher: z.string().max(80).default(""),
    exam_date: day.nullable().default(null),
    duration_minutes: z.number().int().min(1).max(600).nullable().default(null),
    errors: z.unknown(),
  })).max(TRACK_KEYS.length * TRIAL_COUNT).default([]),
});
export type RestoreArchive = z.infer<typeof archiveSchema>;

export function parseArchive(text: string): RestoreArchive {
  try {
    return archiveSchema.parse(JSON.parse(text));
  } catch {
    throw new Error("Geçerli bir SoruKampüs JSON yedeği seçmelisin.");
  }
}

export function archiveIds(archive: RestoreArchive): string[] {
  return [...new Set([...archive.liked_question_ids, ...archive.saved_question_ids, ...archive.collections.flatMap((c) => c.question_ids)])];
}

export function availableIds(ids: string[], available: Set<string>): string[] {
  return [...new Set(ids)].filter((id) => available.has(id));
}

/** What a backup holds, for the confirmation step. */
export function archiveSummary(archive: RestoreArchive): string {
  return `${archiveIds(archive).length} soru bağlantısı, ${archive.collections.length} koleksiyon, ${archive.study_sessions.length} çalışma kaydı, ${archive.focus_sessions.length} odak oturumu ve ${archive.trial_exams.length} deneme`;
}
