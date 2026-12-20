import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "vite";
import { describe, expect, it } from "vitest";

// Only run against the temporary student and completed interval created by the browser check.
const sessionFile = process.env["POMODORO_TEST_SESSION"];
const completedId = process.env["POMODORO_TEST_COMPLETED_ID"];
describe.skipIf(!sessionFile || !completedId)("Pomodoro server rules (temporary student)", () => {
  function client(authenticated = true) {
    if (!sessionFile) throw new Error("Missing temporary test session");
    const session = JSON.parse(readFileSync(sessionFile, "utf8")) as { access_token: string; user_id: string };
    const env = loadEnv("development", process.cwd(), "VITE_");
    const url = env["VITE_SUPABASE_URL"], key = env["VITE_SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("Missing test configuration");
    return { userId: session.user_id, db: createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { "User-Agent": "curl/8.5.0", ...(authenticated ? { Authorization: `Bearer ${session.access_token}` } : {}) } },
    }) };
  }
  it("requires sign-in for timer actions", async () => {
    const { db } = client(false);
    expect((await db.rpc("pomodoro_action")).error).not.toBeNull();
  });
  it("cannot forge timer elapsed time with a direct write", async () => {
    const { db, userId } = client();
    expect((await db.from("pomodoro_timers").update({ elapsed_seconds: 1500 }).eq("user_id", userId)).error).not.toBeNull();
  });
  it("keeps the student's existing timer private from signed-out visitors", async () => {
    const { db, userId } = client();
    const own = await db.from("pomodoro_timers").select("session_id").eq("user_id", userId);
    expect(own.error).toBeNull();
    expect(own.data).toHaveLength(1);
    const anonymous = client(false).db;
    expect((await anonymous.from("pomodoro_timers").select("session_id").eq("user_id", userId)).error).not.toBeNull();
  });
  it("keeps completed work exactly once after repeated syncs and excludes the completed break", async () => {
    const { db, userId } = client();
    for (let i = 0; i < 3; i++) expect((await db.rpc("pomodoro_action")).error).toBeNull();
    const result = await db.from("study_sessions").select("id,minutes").eq("user_id", userId).eq("note", "Pomodoro");
    expect(result.error).toBeNull();
    expect(result.data).toEqual([{ id: completedId, minutes: 25 }]);
  });
});