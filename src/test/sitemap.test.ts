import { describe, expect, it, vi } from "vitest";
import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { sitemapStaticPaths, sitemapXML } from "@/lib/sitemap";
import { sitemapResponse } from "@/lib/sitemap.server";

function testRouter() {
  const root = createRootRoute({ staticData: { sitemap: false } });
  const routes = ["/", "/kesfet", "/atolye", "/hakkimizda", "/kurallar", "/gizlilik", "/iletisim", "/soru/$id"].map((path) =>
    createRoute({ getParentRoute: () => root, path, staticData: { sitemap: true } }),
  );
  const privateLayout = createRoute({ getParentRoute: () => root, id: "private", staticData: { sitemap: "exclude-subtree" } });
  const privatePage = createRoute({ getParentRoute: () => privateLayout, path: "/profil", staticData: { sitemap: true } });
  const auth = createRoute({ getParentRoute: () => root, path: "/auth", staticData: { sitemap: false } });
  return createRouter({ routeTree: root.addChildren([...routes, privateLayout.addChildren([privatePage]), auth]) });
}

type QuestionRow = { id: string; updated_at: string | null };
function mockClient(batches: { data: QuestionRow[] | null; error: null | { message: string } }[]) {
  const range = vi.fn();
  for (const batch of batches) range.mockResolvedValueOnce(batch);
  const order = vi.fn(() => ({ range }));
  const eq = vi.fn(() => ({ order }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  return { client: { from } as unknown as SupabaseClient<Database>, from, select, eq, order, range };
}

describe("Google sitemap", () => {
  it("derives the seven static pages and excludes private, disabled and parameterized paths", () => {
    expect(sitemapStaticPaths(testRouter())).toEqual(["/", "/atolye", "/gizlilik", "/hakkimizda", "/iletisim", "/kesfet", "/kurallar"]);
  });

  it("reads every published batch, including short batches, and uses only stored page dates", async () => {
    const mock = mockClient([
      { data: [{ id: "a", updated_at: "2026-10-01T12:30:00Z" }], error: null },
      { data: [{ id: "b", updated_at: null }, { id: "c", updated_at: "invalid" }], error: null },
      { data: [], error: null },
    ]);
    const response = await sitemapResponse(testRouter(), mock.client);
    const xml = await response.text();
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("application/xml");
    expect(mock.from).toHaveBeenCalledWith("questions");
    expect(mock.select).toHaveBeenCalledWith("id,updated_at");
    expect(mock.eq).toHaveBeenCalledWith("status", "published");
    expect(mock.order).toHaveBeenCalledWith("id");
    expect(mock.range.mock.calls).toEqual([[0, 999], [1, 1000], [3, 1002]]);
    expect(xml).toContain("https://yks-rotanet.lovable.app/soru/a</loc><lastmod>2026-10-01T12:30:00.000Z</lastmod>");
    expect(xml).toContain("https://yks-rotanet.lovable.app/soru/b</loc></url>");
    expect(xml).toContain("https://yks-rotanet.lovable.app/soru/c</loc></url>");
    expect(xml.match(/<lastmod>/g)).toHaveLength(1);
    expect(xml).not.toContain("/profil");
  });

  it("returns an uncached failure instead of partial XML if a later batch fails", async () => {
    const mock = mockClient([
      { data: [{ id: "a", updated_at: null }], error: null },
      { data: null, error: { message: "read denied" } },
    ]);
    const response = await sitemapResponse(testRouter(), mock.client);
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).not.toContain("<urlset");
  });

  it("escapes XML and deduplicates paths without inventing dates", () => {
    const xml = sitemapXML("https://yks-rotanet.lovable.app", [{ path: "/a&b" }, { path: "/a&b" }]);
    expect(xml).toContain("/a&amp;b</loc>");
    expect(xml.match(/<url>/g)).toHaveLength(1);
    expect(xml).not.toContain("lastmod");
    expect(() => sitemapXML("https://yks-rotanet.lovable.app", [{ path: "//other.example" }])).toThrow();
  });
});