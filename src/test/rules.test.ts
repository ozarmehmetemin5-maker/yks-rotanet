import { describe, expect, it } from "vitest";
import { MAX_IMAGE_BYTES, validateImage } from "@/lib/image-rules";
import { googleSearchUrl } from "@/lib/constants";

describe("image upload rules", () => {
  it("accepts JPG, PNG and WEBP", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) {
      expect(validateImage({ type, size: 1000 })).toBeNull();
    }
  });

  it("rejects other formats, including ones disguised by name", () => {
    expect(validateImage({ type: "image/gif", size: 1000 })).not.toBeNull();
    expect(validateImage({ type: "image/svg+xml", size: 1000 })).not.toBeNull();
    expect(validateImage({ type: "application/x-msdownload", size: 1000, name: "soru.jpg" })).not.toBeNull();
  });

  it("rejects empty and oversized files", () => {
    expect(validateImage({ type: "image/png", size: 0 })).not.toBeNull();
    expect(validateImage({ type: "image/png", size: MAX_IMAGE_BYTES })).toBeNull();
    expect(validateImage({ type: "image/png", size: MAX_IMAGE_BYTES + 1 })).not.toBeNull();
  });
});

describe("Google search link", () => {
  it("uses the title and the description when present", () => {
    const url = new URL(googleSearchUrl("Türev sorusu", "maksimum alan"));
    expect(url.origin + url.pathname).toBe("https://www.google.com/search");
    expect(url.searchParams.get("q")).toBe("Türev sorusu maksimum alan");
  });

  it("uses only the title when there is no description", () => {
    expect(new URL(googleSearchUrl("Limit", null)).searchParams.get("q")).toBe("Limit");
  });
});
