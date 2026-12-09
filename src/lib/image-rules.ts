// Upload rules for question/solution/avatar images. The storage bucket enforces the same limits.
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES_PER_QUESTION = 8;

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export function imageExtension(type: string): string | null {
  return EXT[type] ?? null;
}

/** Returns a Turkish error message, or null when the file is acceptable. */
export function validateImage(file: { type: string; size: number; name?: string }): string | null {
  if (!imageExtension(file.type)) return "Yalnızca JPG, PNG veya WEBP görseller yüklenebilir.";
  if (file.size <= 0) return "Dosya boş görünüyor.";
  if (file.size > MAX_IMAGE_BYTES) return "Görsel 5 MB'tan büyük olamaz.";
  return null;
}
