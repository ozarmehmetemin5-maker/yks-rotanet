import { describe, expect, it } from "vitest";
import { MAX_VIDEO_BYTES, normalizeVideoLink, parseVideoSource, parseYoutubeId, resumeAt, validateQuestionVideo, validateVideo } from "@/lib/video-rules";

describe("solution video upload rules", () => {
  it("accepts MP4, WEBM and MOV up to 200 MB", () => {
    for (const type of ["video/mp4", "video/webm", "video/quicktime"]) expect(validateVideo({ type, size: 1000 })).toBeNull();
    expect(MAX_VIDEO_BYTES).toBe(200 * 1024 * 1024);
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

describe("administrator's question video", () => {
  it("accepts only MP4 and WEBM up to 200 MB", () => {
    expect(validateQuestionVideo({ type: "video/mp4", size: 200 * 1024 * 1024 })).toBeNull();
    expect(validateQuestionVideo({ type: "video/webm", size: 1000 })).toBeNull();
    expect(validateQuestionVideo({ type: "video/quicktime", size: 1000 })).not.toBeNull();
    expect(validateQuestionVideo({ type: "video/mp4", size: 200 * 1024 * 1024 + 1 })).toContain("200 MB");
  });

  it("stores YouTube and Vimeo links in one form and rejects anything else", () => {
    expect(normalizeVideoLink("youtu.be/dQw4w9WgXcQ")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(normalizeVideoLink("https://player.vimeo.com/video/123456789?h=abc123def0")).toBe("https://vimeo.com/123456789/abc123def0");
    expect(normalizeVideoLink("https://vimeo.com/123456789")).toBe("https://vimeo.com/123456789");
    expect(normalizeVideoLink("https://example.com/video.mp4")).toBeNull();
    expect(parseVideoSource("https://vimeo.com/123456789")).toEqual({ kind: "vimeo", id: "123456789", hash: null });
    expect(parseVideoSource("a/video/b.mp4")).toEqual({ kind: "file", path: "a/video/b.mp4" });
    expect(parseVideoSource(null)).toBeNull();
  });

  it("continues from the saved second, but not from the very start or the very end", () => {
    expect(resumeAt(200.7, 600)).toBe(200);
    expect(resumeAt(3, 600)).toBe(0);
    expect(resumeAt(595, 600)).toBe(0);
  });
});
