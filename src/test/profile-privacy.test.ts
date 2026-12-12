import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "vite";
import { describe, expect, it } from "vitest";

const policy = readFileSync("drizzle/migrations/0006_restrict_profile_reads_to_owner_and_admin.sql", "utf8");

describe("private profile access", () => {
  it("removes public access and limits the read policy to signed-in users", () => {
    expect(policy).toContain('DROP POLICY "Profiles are public"');
    expect(policy).toContain("FOR SELECT TO authenticated");
    expect(policy).not.toMatch(/USING\s*\(true\)/i);
  });

  it("preserves owner access and administrator access only", () => {
    expect(policy).toContain("USING (id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)))");
    expect(policy).not.toMatch(/FOR\s+(UPDATE|INSERT|DELETE|ALL)/i);
  });

  it("does not expose any profiles to an anonymous live request", async () => {
    const env = loadEnv("development", process.cwd(), "VITE_");
    const url = env["VITE_SUPABASE_URL"];
    const key = env["VITE_SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("Missing test configuration");
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const result = await db.from("profiles").select("id");
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
  });
});