import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "vite";
import { describe, expect, it } from "vitest";

const policy = readFileSync("drizzle/migrations/0007_bind_visible_images_to_storage_owner.sql", "utf8");

describe("shared storage uploader binding", () => {
  it("requires the actual uploader and reference owner to match the file namespace", () => {
    expect(policy).toContain("AND coalesce(storage.objects.owner_id, storage.objects.owner::text) = (storage.foldername(storage.objects.name))[1]");
    expect(policy).toContain("AND qi.user_id::text = (storage.foldername(storage.objects.name))[1]");
    expect(policy).toContain("AND q.user_id = qi.user_id");
    expect(policy).toContain("AND s.user_id::text = (storage.foldername(storage.objects.name))[1]");
    expect(policy).toContain("AND p.id::text = (storage.foldername(storage.objects.name))[1]");
  });

  it("still downloads a published question image with anonymous access", async () => {
    const env = loadEnv("development", process.cwd(), "VITE_");
    const url = env["VITE_SUPABASE_URL"];
    const key = env["VITE_SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("Missing test configuration");
    const db = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      } },
    });
    const images = await db.from("question_images").select("path").limit(1);
    expect(images.error).toBeNull();
    const image = images.data?.[0];
    if (!image) throw new Error("A published image is required for this live regression");
    const result = await db.storage.from("soru-gorselleri").download(image.path);
    expect(result.error).toBeNull();
    expect(result.data?.size).toBeGreaterThan(0);
  });
});