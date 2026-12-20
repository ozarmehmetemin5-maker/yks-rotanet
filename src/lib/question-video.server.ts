import { z } from "zod";
import { VIDEO_BUCKET } from "./video-rules";

/**
 * Streams the uploaded solution video of a published question, as a signed-out visitor: the database rules
 * decide on every request, so a withdrawn question stops playing and no shareable token ever exists.
 * Range headers pass through, which is what lets phones seek and start without downloading the whole file.
 */
export async function questionVideoResponse(id: string, request: Request): Promise<Response> {
  if (!z.string().uuid().safeParse(id).success) return new Response("Not found", { status: 404 });
  const base = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!base || !key) return new Response("Unavailable", { status: 503 });
  const lookup = await fetch(`${base}/rest/v1/questions?id=eq.${id}&status=eq.published&select=video_url`, { headers: { apikey: key } });
  if (!lookup.ok) return new Response("Unavailable", { status: 502 });
  const rows: unknown = await lookup.json();
  const parsed = z.array(z.object({ video_url: z.string().nullable() })).safeParse(rows);
  const path = parsed.success ? parsed.data[0]?.video_url : null;
  if (!path || /^https?:\/\//.test(path)) return new Response("Not found", { status: 404 });
  const range = request.headers.get("Range");
  const file = await fetch(`${base}/storage/v1/object/authenticated/${VIDEO_BUCKET}/${path}`, { headers: { apikey: key, ...(range ? { Range: range } : {}) } });
  if (!file.ok || !file.body) return new Response("Not found", { status: 404 });
  const headers = new Headers({ "Accept-Ranges": "bytes", "Cache-Control": "no-store", "Content-Type": file.headers.get("Content-Type") ?? "video/mp4" });
  for (const name of ["Content-Length", "Content-Range"]) {
    const value = file.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(file.body, { status: file.status, headers });
}
