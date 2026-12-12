import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "vite";
import { describe, expect, it } from "vitest";

// Read-only live regression: optional temporary session file, never token output.
const sessionFile = process.env["ROLE_TEST_SESSION"];
const targetId = process.env["ROLE_TEST_OTHER_ADMIN"];

describe.skipIf(!sessionFile || !targetId)("role lookup access (live)", () => {
  function client(authenticated: boolean) {
    if (!sessionFile) throw new Error("Missing test session");
    const session = JSON.parse(readFileSync(sessionFile, "utf8")) as { access_token: string; user_id: string };
    const env = loadEnv("development", process.cwd(), "VITE_");
    const url = env["VITE_SUPABASE_URL"];
    const key = env["VITE_SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("Missing test configuration");
    const db = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: authenticated ? { Authorization: `Bearer ${session.access_token}` } : {} },
    });
    return { db, userId: session.user_id };
  }

  it("does not reveal another account's administrator role", async () => {
    const { db, userId } = client(true);
    expect(userId).not.toBe(targetId);
    const result = await db.rpc("has_role", { _user_id: targetId!, _role: "admin" });
    expect(result.error).toBeNull();
    expect(result.data).toBe(false);
  });

  it("preserves the caller's own role check", async () => {
    const { db, userId } = client(true);
    const own = await db.from("user_roles").select("role").eq("user_id", userId).eq("role", "admin");
    expect(own.error).toBeNull();
    const result = await db.rpc("has_role", { _user_id: userId, _role: "admin" });
    expect(result.error).toBeNull();
    expect(result.data).toBe((own.data ?? []).length > 0);
  });

  it("denies anonymous role lookups", async () => {
    const { db } = client(false);
    const result = await db.rpc("has_role", { _user_id: targetId!, _role: "admin" });
    expect(result.error).not.toBeNull();
  });
});