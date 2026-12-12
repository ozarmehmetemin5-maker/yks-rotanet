import { supabase } from "@/integrations/supabase/client";
import { archiveIds, availableIds, type RestoreArchive } from "./archive-schema";
import { fetchCollections } from "./data";
import { parseMarks } from "./trials";
import type { Json } from "@/integrations/supabase/types";

/** Additive restore, under the current user's RLS; never overwrite or recreate questions. */
export async function restoreArchive(archive: RestoreArchive, userId: string) {
  const { data, error: authError } = await supabase.auth.getUser();
  if (authError || data.user?.id !== userId) throw new Error("Geri yüklemek için giriş yapmalısın.");
  const ids = archiveIds(archive);
  const available = new Set<string>();
  for (let offset = 0; offset < ids.length; offset += 100) {
    const { data: rows, error } = await supabase.from("questions").select("id").in("id", ids.slice(offset, offset + 100));
    if (error) throw new Error(error.message);
    rows.forEach((r) => available.add(r.id));
  }
  const check = (error: { message: string } | null) => {
    if (error) throw new Error("Geri yükleme tamamlanamadı. Eklenenler korunur; tekrar deneyebilirsin. " + error.message);
  };
  for (const table of ["likes", "bookmarks"] as const) {
    const source = table === "likes" ? archive.liked_question_ids : archive.saved_question_ids;
    const rows = availableIds(source, available).map((question_id) => ({ user_id: userId, question_id }));
    for (let offset = 0; offset < rows.length; offset += 100) {
      const { error } = await supabase.from(table).upsert(rows.slice(offset, offset + 100), { onConflict: "user_id,question_id", ignoreDuplicates: true });
      check(error);
    }
  }
  const collections = await fetchCollections(userId);
  const byName = new Map(collections.map((c) => [c.name, c.id]));
  for (const collection of archive.collections) {
    let collectionId = byName.get(collection.name);
    if (!collectionId) {
      const { data: created, error } = await supabase.from("collections").insert({ user_id: userId, name: collection.name }).select("id").single();
      check(error);
      if (!created) throw new Error("Koleksiyon oluşturulamadı.");
      collectionId = created.id;
      byName.set(collection.name, collectionId);
    }
    const rows = availableIds(collection.question_ids, available).map((question_id) => ({ collection_id: collectionId, question_id }));
    for (let offset = 0; offset < rows.length; offset += 100) {
      const { error } = await supabase.from("collection_questions").upsert(rows.slice(offset, offset + 100), { onConflict: "collection_id,question_id", ignoreDuplicates: true });
      check(error);
    }
  }
  // Study time, focus sessions and trials: rows keep their own ids, so a repeated restore adds nothing twice,
  // and a trial slot that is already filled is left as it is.
  const batches = async <T,>(rows: T[], write: (part: T[]) => PromiseLike<{ error: { message: string } | null }>) => {
    for (let offset = 0; offset < rows.length; offset += 100) check((await write(rows.slice(offset, offset + 100))).error);
  };
  await batches(archive.focus_sessions.map((s) => ({ ...s, events: s.events as Json[], user_id: userId })), (part) => supabase.from("focus_sessions").upsert(part, { onConflict: "id", ignoreDuplicates: true }));
  const { data: ownFocus, error: focusError } = await supabase.from("focus_sessions").select("id").eq("user_id", userId).limit(5000);
  check(focusError);
  const focusIds = new Set((ownFocus ?? []).map((f) => f.id));
  await batches(archive.study_sessions.map((s) => ({ ...s, focus_session_id: s.focus_session_id && focusIds.has(s.focus_session_id) ? s.focus_session_id : null, user_id: userId })), (part) => supabase.from("study_sessions").upsert(part, { onConflict: "id", ignoreDuplicates: true }));
  await batches(archive.trial_exams.map((t) => ({ ...t, errors: parseMarks(t.errors), user_id: userId })), (part) => supabase.from("trial_exams").upsert(part, { onConflict: "user_id,track,position", ignoreDuplicates: true }));
  return { available: available.size, skipped: ids.length - available.size, collections: new Set(archive.collections.map((c) => c.name)).size, study: archive.study_sessions.length, focus: archive.focus_sessions.length, trials: archive.trial_exams.length };
}