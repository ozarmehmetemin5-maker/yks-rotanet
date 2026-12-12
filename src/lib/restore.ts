import { supabase } from "@/integrations/supabase/client";
import { archiveIds, availableIds, type RestoreArchive } from "./archive-schema";
import { fetchCollections } from "./data";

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
  return { available: available.size, skipped: ids.length - available.size, collections: new Set(archive.collections.map((c) => c.name)).size };
}