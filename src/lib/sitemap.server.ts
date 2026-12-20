import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { AnyRouter } from "@tanstack/react-router";
import { isSitemapRouteIncluded, sitemapPathForLocation, sitemapStaticPaths, sitemapXML, type SitemapEntry } from "./sitemap";

const BASE_URL = "https://yks-rotanet.lovable.app";
const QUESTION_ROUTE = "/soru/$id";

/** Session-free public credentials; never inherit the requester's session. */
export function sitemapVisitorClient(): SupabaseClient<Database> {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Sitemap public credentials unavailable");
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

/** Continue even when the service returns fewer rows than requested. Fail closed on any batch error. */
export async function appendPublishedQuestions(router: AnyRouter, client: SupabaseClient<Database>, entries: SitemapEntry[]): Promise<void> {
  if (!isSitemapRouteIncluded(router.routesById[QUESTION_ROUTE])) return;
  const pageSize = 1000;
  for (let offset = 0; ; ) {
    const { data, error } = await client.from("questions").select("id,updated_at")
      .eq("status", "published").order("id").range(offset, offset + pageSize - 1);
    if (error) throw error;
    if (!data) throw new Error("Sitemap question query returned no data");
    if (data.length === 0) break;
    for (const row of data) {
      const location = router.buildLocation({ to: QUESTION_ROUTE, params: { id: row.id }, search: () => ({}), hash: "" });
      const path = sitemapPathForLocation(router, location, QUESTION_ROUTE);
      if (path) {
        // Stored page-specific timestamp only; never substitute build/request time.
        const date = row.updated_at ? new Date(row.updated_at) : null;
        const lastmod = date && Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
        entries.push({ path, ...(lastmod ? { lastmod } : {}) });
      }
    }
    offset += data.length;
  }
}

export async function sitemapResponse(router: AnyRouter, client: SupabaseClient<Database>): Promise<Response> {
  try {
    const entries: SitemapEntry[] = sitemapStaticPaths(router).map((path) => ({ path }));
    await appendPublishedQuestions(router, client, entries);
    return new Response(sitemapXML(BASE_URL, entries), {
      headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" },
    });
  } catch {
    // Never expose a successful but incomplete sitemap to Google.
    return sitemapUnavailableResponse();
  }
}

export function sitemapUnavailableResponse(): Response {
  return new Response("Sitemap şu anda hazırlanamadı. Lütfen tekrar deneyin.", {
    status: 503,
    headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
  });
}