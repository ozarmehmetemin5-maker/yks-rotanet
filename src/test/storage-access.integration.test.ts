import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { loadEnv } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Opt-in live RLS regression. Supply temporary session FILE paths, never tokens
// on the command line. Only records created here are removed in afterAll.
const ownerFile = process.env["STORAGE_TEST_OWNER_SESSION"];
const visitorFile = process.env["STORAGE_TEST_VISITOR_SESSION"];
const bucket = "soru-gorselleri";

describe.skipIf(!ownerFile || !visitorFile)("shared image ownership (live RLS)", () => {
  let owner: SupabaseClient;
  let visitor: SupabaseClient;
  let anonymous: SupabaseClient;
  let ownerId: string;
  let visitorId: string;
  let privatePath: string;
  let solutionPath: string;
  let ownerQuestion: string | undefined;
  let visitorQuestion: string | undefined;
  const uploaded: Array<{ client: SupabaseClient; path: string }> = [];

  function session(file: string) {
    const data = JSON.parse(readFileSync(file, "utf8")) as { access_token: string; user_id: string };
    if (!data.access_token || !data.user_id) throw new Error("Missing test session");
    return data;
  }

  beforeAll(async () => {
    const env = loadEnv("development", process.cwd(), "VITE_");
    const key = env["VITE_SUPABASE_PUBLISHABLE_KEY"];
    const url = env["VITE_SUPABASE_URL"];
    if (!key || !url || !ownerFile || !visitorFile) throw new Error("Missing live-test configuration");
    const makeClient = (token?: string) => createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, storageKey: `storage-test-${randomUUID()}` },
      global: { fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (token) headers.set("Authorization", `Bearer ${token}`);
        else headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      } },
    });
    const a = session(ownerFile);
    const b = session(visitorFile);
    expect(a.user_id).not.toBe(b.user_id);
    ownerId = a.user_id;
    visitorId = b.user_id;
    owner = makeClient(a.access_token);
    visitor = makeClient(b.access_token);
    anonymous = makeClient();
    privatePath = `${ownerId}/security-test/${randomUUID()}.png`;
    solutionPath = `${visitorId}/security-test/${randomUUID()}.png`;
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64");
    for (const [client, path] of [[owner, privatePath], [visitor, solutionPath]] as const) {
      const result = await client.storage.from(bucket).upload(path, png, { contentType: "image/png" });
      expect(result.error).toBeNull();
      uploaded.push({ client, path });
    }
    for (const [client, id, status] of [[owner, ownerId, "draft"], [visitor, visitorId, "published"]] as const) {
      const result = await client.from("questions").insert({ user_id: id, title: "Temporary storage ownership test", exam_type: "TYT", subject: "matematik", status }).select("id").single();
      expect(result.error).toBeNull();
      if (!result.data) throw new Error("Test question was not created");
      if (client === owner) ownerQuestion = result.data.id as string;
      else visitorQuestion = result.data.id as string;
    }
    const image = await owner.from("question_images").insert({ question_id: ownerQuestion, user_id: ownerId, path: privatePath });
    expect(image.error).toBeNull();
    const foreignImage = await visitor.from("question_images").insert({ question_id: visitorQuestion, user_id: visitorId, path: privatePath });
    expect(foreignImage.error).toBeNull();
  }, 30000);

  afterAll(async () => {
    const errors: unknown[] = [];
    if (visitor) {
      const result = await visitor.from("profiles").update({ avatar_url: null }).eq("id", visitorId);
      if (result.error) errors.push(result.error);
    }
    for (const { client, path } of uploaded) {
      const result = await client.storage.from(bucket).remove([path]);
      if (result.error) errors.push(result.error);
    }
    for (const [client, id] of [[owner, ownerQuestion], [visitor, visitorQuestion]] as const) {
      if (client && id) {
        const result = await client.from("questions").delete().eq("id", id);
        if (result.error) errors.push(result.error);
      }
    }
    expect(errors).toEqual([]);
  }, 30000);

  async function canDownload(client: SupabaseClient, path: string) {
    const result = await client.storage.from(bucket).download(path);
    return !result.error && result.data !== null;
  }

  it("keeps draft images private despite a foreign published question reference", async () => {
    expect(await canDownload(owner, privatePath)).toBe(true);
    expect(await canDownload(visitor, privatePath)).toBe(false);
    expect(await canDownload(anonymous, privatePath)).toBe(false);
  });

  it("does not expose another owner's file through a forged avatar reference", async () => {
    const result = await visitor.from("profiles").update({ avatar_url: privatePath }).eq("id", visitorId);
    expect(result.error).toBeNull();
    expect(await canDownload(visitor, privatePath)).toBe(false);
    expect(await canDownload(anonymous, privatePath)).toBe(false);
    const reset = await visitor.from("profiles").update({ avatar_url: null }).eq("id", visitorId);
    expect(reset.error).toBeNull();
  });

  it("rejects foreign solution references but shares the solution author's images", async () => {
    const solution = await visitor.from("solutions").insert({ question_id: visitorQuestion, user_id: visitorId }).select("id").single();
    expect(solution.error).toBeNull();
    if (!solution.data) throw new Error("Test solution was not created");
    const steps = await visitor.from("solution_steps").insert([
      { solution_id: solution.data.id, position: 0, image_path: privatePath },
      { solution_id: solution.data.id, position: 1, image_path: solutionPath },
    ]);
    expect(steps.error).toBeNull();
    expect(await canDownload(anonymous, privatePath)).toBe(false);
    expect(await canDownload(anonymous, solutionPath)).toBe(true);
  });

  it("shares an owner's avatar but not an unreferenced private file", async () => {
    const path = `${visitorId}/security-test/${randomUUID()}.png`;
    const result = await visitor.storage.from(bucket).upload(path, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64"), { contentType: "image/png" });
    expect(result.error).toBeNull();
    uploaded.push({ client: visitor, path });
    expect(await canDownload(anonymous, path)).toBe(false);
    const avatar = await visitor.from("profiles").update({ avatar_url: path }).eq("id", visitorId);
    expect(avatar.error).toBeNull();
    expect(await canDownload(anonymous, path)).toBe(true);
    const reset = await visitor.from("profiles").update({ avatar_url: null }).eq("id", visitorId);
    expect(reset.error).toBeNull();
    expect(await canDownload(anonymous, path)).toBe(false);
  });

  it("preserves published question images and removes shared access when drafted", async () => {
    const publish = await owner.from("questions").update({ status: "published" }).eq("id", ownerQuestion);
    expect(publish.error).toBeNull();
    expect(await canDownload(visitor, privatePath)).toBe(true);
    expect(await canDownload(anonymous, privatePath)).toBe(true);
    const draft = await owner.from("questions").update({ status: "draft" }).eq("id", ownerQuestion);
    expect(draft.error).toBeNull();
    expect(await canDownload(anonymous, privatePath)).toBe(false);
  });
});