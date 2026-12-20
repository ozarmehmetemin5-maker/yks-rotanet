/** Pure rules for video links, short links, invites and visit sources; browser storage lives in acquisition.ts. */
import { parseYoutubeId } from "./video-rules";

export const SITE_URL = "https://yks-rotanet.lovable.app";

const INSTAGRAM = /^\/(reel|reels|p|tv)\/([A-Za-z0-9_-]{5,40})\/?$/;

/** Normalises an Instagram post or reel link to the form the database accepts; null when it is not one. */
export function parseInstagramUrl(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (url.hostname.toLowerCase().replace(/^(www|m)\./, "") !== "instagram.com") return null;
  const hit = INSTAGRAM.exec(url.pathname);
  if (!hit) return null;
  return `https://www.instagram.com/${hit[1] === "reels" ? "reel" : hit[1]}/${hit[2]}/`;
}

export type VideoLink = { youtube_id: string | null; instagram_url: string | null };

/** An optional YouTube or Instagram link on a question; `null` means the text is neither. */
export function parseVideoLink(input: string): VideoLink | null {
  if (!input.trim()) return { youtube_id: null, instagram_url: null };
  const youtube = parseYoutubeId(input);
  if (youtube) return { youtube_id: youtube, instagram_url: null };
  const instagram = parseInstagramUrl(input);
  return instagram ? { youtube_id: null, instagram_url: instagram } : null;
}

export const instagramEmbedUrl = (url: string) => `${url}embed`;

/** Only paths inside the site may be used to send someone back after sign-in. */
export function safeReturnPath(path: unknown): string | null {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//") || path.includes("\\") || path.length > 300) return null;
  if (path === "/auth" || path.startsWith("/auth?") || path.startsWith("/reset-password")) return null;
  return path;
}

export const shortUrl = (origin: string, code: string) => `${origin}/s/${code}`;
export const inviteUrl = (origin: string, code: string) => `${origin}/?davet=${code}`;

const clean = (v: string | null, max: number) => (v ?? "").trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "").slice(0, max);

export type Visit = { source: string | null; campaign: string; invite: string | null };

/** What a landing URL says about where the visitor came from; /youtube and /instagram count as sources on their own. */
export function readVisit(pathname: string, search: string): Visit {
  const params = new URLSearchParams(search);
  const fromPath = pathname === "/youtube" ? "youtube" : pathname === "/instagram" ? "instagram" : "";
  const source = clean(params.get("utm_source"), 40) || fromPath;
  const invite = (params.get("davet") ?? "").trim().toUpperCase();
  return { source: source || null, campaign: clean(params.get("utm_campaign"), 80), invite: /^[A-Z0-9]{6,12}$/.test(invite) ? invite : null };
}
