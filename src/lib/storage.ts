import { supabase } from "@/integrations/supabase/client";
import { imageExtension, validateImage } from "./image-rules";
import { validateVideo, videoExtension, VIDEO_BUCKET } from "./video-rules";

export const BUCKET = "soru-gorselleri";
const imageUrls = new Set<string>();
let cleanupRegistered = false;

/** Downloads under current RLS; local URLs cannot grant another visitor access. */
export async function signPaths(paths: Array<string | null | undefined>): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const toSign: string[] = [];
  for (const p of paths) {
    if (!p || out.has(p)) continue;
    if (/^https?:\/\//.test(p)) out.set(p, p);
    else if (!toSign.includes(p)) toSign.push(p);
  }
  if (toSign.length === 0) return out;
  // Bound concurrent downloads, and never reuse bytes across permission checks.
  for (let offset = 0; offset < toSign.length; offset += 4) {
    await Promise.all(toSign.slice(offset, offset + 4).map(async (path) => {
      const { data, error } = await supabase.storage.from(BUCKET).download(path);
      if (error || !data) return;
      const url = URL.createObjectURL(data);
      imageUrls.add(url);
      out.set(path, url);
    }));
  }
  if (!cleanupRegistered && typeof window !== "undefined") {
    cleanupRegistered = true;
    window.addEventListener("pagehide", () => {
      for (const url of imageUrls) URL.revokeObjectURL(url);
      imageUrls.clear();
    });
  }
  return out;
}

export async function uploadImage(userId: string, folder: string, file: File): Promise<string> {
  const problem = validateImage(file);
  if (problem) throw new Error(problem);
  const ext = imageExtension(file.type) ?? "jpg";
  const path = `${userId}/${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error("Görsel yüklenemedi: " + error.message);
  return path;
}

export async function removeImages(paths: string[]): Promise<void> {
  const own = paths.filter((p) => p && !/^https?:\/\//.test(p));
  if (own.length) await supabase.storage.from(BUCKET).remove(own);
}

export async function fetchImageBlob(path: string): Promise<Blob> {
  if (/^https?:\/\//.test(path)) {
    const r = await fetch(path);
    if (!r.ok) throw new Error("Görsel indirilemedi");
    return r.blob();
  }
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error || !data) throw new Error("Görsel indirilemedi");
  return data;
}

export async function uploadVideo(userId: string, file: File): Promise<string> {
  const problem = validateVideo(file);
  if (problem) throw new Error(problem);
  const path = `${userId}/video/${crypto.randomUUID()}.${videoExtension(file.type) ?? "mp4"}`;
  const { error } = await supabase.storage.from(VIDEO_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error("Video yüklenemedi: " + error.message);
  return path;
}

export async function removeVideos(paths: string[]): Promise<void> {
  const own = paths.filter(Boolean);
  if (own.length) await supabase.storage.from(VIDEO_BUCKET).remove(own);
}

/** Downloads under current RLS, like images: no shareable link is ever created. */
export async function fetchVideoBlob(path: string): Promise<Blob> {
  const { data, error } = await supabase.storage.from(VIDEO_BUCKET).download(path);
  if (error || !data) throw new Error("Video açılamadı. Lütfen tekrar dene.");
  return data;
}
