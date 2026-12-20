// Upload rules for solution videos. The storage bucket enforces the same limits.
export const VIDEO_BUCKET = "cozum-videolari";
export const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"] as const;
export const VIDEO_ACCEPT = ALLOWED_VIDEO_TYPES.join(",");
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

const EXT: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };

export function videoExtension(type: string): string | null {
  return EXT[type] ?? null;
}

/** Returns a Turkish error message, or null when the file is acceptable. */
export function validateVideo(file: { type: string; size: number }): string | null {
  if (!videoExtension(file.type)) return "Yalnızca MP4, WEBM veya MOV videolar yüklenebilir.";
  if (file.size <= 0) return "Dosya boş görünüyor.";
  if (file.size > MAX_VIDEO_BYTES) return "Video 100 MB'tan büyük olamaz. Daha uzun videolar için YouTube linki ekle.";
  return null;
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "youtube-nocookie.com"]);

/** Extracts the video id from a YouTube link (watch, youtu.be, shorts, embed, live); null when it is not one. */
export function parseYoutubeId(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | null = null;
  if (host === "youtu.be") id = parts[0] ?? null;
  else if (YOUTUBE_HOSTS.has(host)) {
    if (parts[0] === "watch") id = url.searchParams.get("v");
    else if (parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "live") id = parts[1] ?? null;
  }
  return id && YOUTUBE_ID.test(id) ? id : null;
}

export function youtubeEmbedUrl(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
}

export function youtubeWatchUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`;
}

export function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}
