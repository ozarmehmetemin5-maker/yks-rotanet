import { describe, expect, it } from "vitest";
import { MAX_VIDEO_BYTES, parseYoutubeId, validateVideo } from "@/lib/video-rules";

describe("solution video upload rules", () => {
  it("accepts MP4, WEBM and MOV up to 100 MB", () => {
    for (const type of ["video/mp4", "video/webm", "video/quicktime"]) expect(validateVideo({ type, size: 1000 })).toBeNull();
    expect(MAX_VIDEO_BYTES).toBe(100 * 1024 * 1024);
    expect(validateVideo({ type: "video/mp4", size: MAX_VIDEO_BYTES })).toBeNull();
  });

  it("rejects other formats, empty and oversized files", () => {
    expect(validateVideo({ type: "video/x-msvideo", size: 1000 })).not.toBeNull();
    expect(validateVideo({ type: "image/png", size: 1000 })).not.toBeNull();
    expect(validateVideo({ type: "video/mp4", size: 0 })).not.toBeNull();
    expect(validateVideo({ type: "video/mp4", size: MAX_VIDEO_BYTES + 1 })).not.toBeNull();
  });
});

describe("YouTube solution links", () => {
  it("reads the video id from every common link shape", () => {
    const id = "dQw4w9WgXcQ";
    for (const link of [
      `https://www.youtube.com/watch?v=${id}`,
      `https://m.youtube.com/watch?v=${id}&t=42s`,
      `https://youtu.be/${id}?si=abc`,
      `youtu.be/${id}`,
      `https://www.youtube.com/shorts/${id}`,
      `https://www.youtube.com/embed/${id}`,
      `https://www.youtube.com/live/${id}`,
      `  https://youtube.com/watch?v=${id}  `,
    ]) expect(parseYoutubeId(link)).toBe(id);
  });

  it("rejects links that are not a YouTube video", () => {
    for (const link of ["", "merhaba", "https://example.com/watch?v=dQw4w9WgXcQ", "https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ", "https://www.youtube.com/watch?v=kisa", "https://www.youtube.com/@kanal", "javascript:alert(1)"]) {
      expect(parseYoutubeId(link)).toBeNull();
    }
  });
});
