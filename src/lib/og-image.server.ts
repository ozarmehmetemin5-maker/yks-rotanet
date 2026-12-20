import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

const BUCKET = "soru-gorselleri";

/** Reads as a signed-out visitor, so the database rules decide: only images of published questions come back. */
function visitorClient() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      // Opaque sb_ keys are not JWTs: they travel as apikey, never as the bearer.
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

/** The first image of a published question, for link previews. Checked again on every request, so a withdrawn question stops being served. */
export async function questionImageResponse(id: string): Promise<Response> {
  if (!z.string().uuid().safeParse(id).success) return new Response("Not found", { status: 404 });
  const client = visitorClient();
  if (!client) return new Response("Unavailable", { status: 503 });
  const { data: row } = await client.from("question_images").select("path,questions!question_images_question_id_fkey!inner(status)").eq("question_id", id).eq("questions.status", "published").order("position").limit(1).maybeSingle();
  if (!row) return new Response("Not found", { status: 404 });
  const { data: blob } = await client.storage.from(BUCKET).download(row.path);
  if (!blob) return new Response("Not found", { status: 404 });
  return new Response(await blob.arrayBuffer(), { headers: { "Content-Type": blob.type || "image/jpeg", "Cache-Control": "public, max-age=300" } });
}
