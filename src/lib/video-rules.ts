// Upload rules for solution videos. The storage bucket enforces the same limits.
export const VIDEO_BUCKET = "cozum-videolari";
export const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"] as const;
export const VIDEO_ACCEPT = ALLOWED_VIDEO_TYPES.join(",");
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;

const EXT: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };

export function videoExtension(type: string): string | null {
  return EXT[type] ?? null;
}

/** Returns a Turkish error message, or null when the file is acceptable. */
export function validateVideo(file: { type: string; size: number }): string | null {
  if (!videoExtension(file.type)) return "Yalnızca MP4, WEBM veya MOV videolar yüklenebilir.";
  if (file.size <= 0) return "Dosya boş görünüyor.";
  if (file.size > MAX_VIDEO_BYTES) return "Video 200 MB'tan büyük olamaz. Daha uzun videolar için YouTube linki ekle.";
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

// The administrator's solution video on a question: only formats every phone browser plays.
export const QUESTION_VIDEO_TYPES = ["video/mp4", "video/webm"] as const;
export const QUESTION_VIDEO_ACCEPT = QUESTION_VIDEO_TYPES.join(",");

/** Returns a Turkish error message, or null when the file is acceptable. */
export function validateQuestionVideo(file: { type: string; size: number }): string | null {
  if (!(QUESTION_VIDEO_TYPES as readonly string[]).includes(file.type)) return "Yalnızca MP4 veya WEBM videolar yüklenebilir.";
  if (file.size <= 0) return "Dosya boş görünüyor.";
  if (file.size > MAX_VIDEO_BYTES) return `Bu video ${formatMegabytes(file.size)}; en fazla 200 MB yüklenebilir. Daha uzun videolar için YouTube ya da Vimeo linki ekle.`;
  return null;
}

/** Reads a Vimeo link (vimeo.com/ID, vimeo.com/ID/HASH, player.vimeo.com/video/ID?h=HASH). */
export function parseVimeo(input: string): { id: string; hash: string | null } | null {
  const text = input.trim();
  if (!text) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | undefined, hash: string | null | undefined;
  if (host === "vimeo.com") { id = parts[0]; hash = parts[1] ?? null; }
  else if (host === "player.vimeo.com" && parts[0] === "video") { id = parts[1]; hash = url.searchParams.get("h"); }
  if (!id || !/^[0-9]{6,12}$/.test(id)) return null;
  if (hash && !/^[0-9a-f]{6,16}$/.test(hash)) return null;
  return { id, hash: hash ?? null };
}

/** The one stored form of a YouTube or Vimeo link; null when the text is neither. */
export function normalizeVideoLink(input: string): string | null {
  const youtube = parseYoutubeId(input);
  if (youtube) return youtubeWatchUrl(youtube);
  const vimeo = parseVimeo(input);
  return vimeo ? `https://vimeo.com/${vimeo.id}${vimeo.hash ? `/${vimeo.hash}` : ""}` : null;
}

export type VideoSource = { kind: "file"; path: string } | { kind: "youtube"; id: string } | { kind: "vimeo"; id: string; hash: string | null };

/** What a question's stored video value points at: an uploaded file or an outside player. */
export function parseVideoSource(value: string | null | undefined): VideoSource | null {
  if (!value) return null;
  if (!/^https?:\/\//.test(value)) return { kind: "file", path: value };
  const youtube = parseYoutubeId(value);
  if (youtube) return { kind: "youtube", id: youtube };
  const vimeo = parseVimeo(value);
  return vimeo ? { kind: "vimeo", ...vimeo } : null;
}

export function vimeoEmbedUrl(id: string, hash: string | null): string {
  return `https://player.vimeo.com/video/${id}?autoplay=1&dnt=1${hash ? `&h=${hash}` : ""}`;
}

export const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;

/** Where to continue: nowhere for the first seconds or when the video was all but finished. */
export function resumeAt(saved: number, duration: number): number {
  if (!Number.isFinite(saved) || saved < 5) return 0;
  if (Number.isFinite(duration) && duration > 0 && saved > duration - 10) return 0;
  return Math.floor(saved);
}

export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

const resumeKey = (key: string) => `rotanet:video:${key}`;

/** The second a student stopped at, kept on this device only. */
export function readResume(key: string): number {
  try {
    const value = Number(window.localStorage.getItem(resumeKey(key)));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function writeResume(key: string, seconds: number | null): void {
  try {
    if (seconds === null) window.localStorage.removeItem(resumeKey(key));
    else window.localStorage.setItem(resumeKey(key), String(Math.floor(seconds)));
  } catch {
    // Private mode: the video still plays, it just starts from the beginning next time.
  }
}
