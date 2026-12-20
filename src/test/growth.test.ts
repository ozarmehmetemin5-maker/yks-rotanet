import { describe, expect, it } from "vitest";
import { inviteUrl, parseInstagramUrl, parseVideoLink, readVisit, safeReturnPath, shortUrl } from "@/lib/growth";

describe("question video link", () => {
  it("accepts YouTube and Instagram links and nothing else", () => {
    expect(parseVideoLink("")).toEqual({ youtube_id: null, instagram_url: null });
    expect(parseVideoLink("https://youtu.be/dQw4w9WgXcQ")).toEqual({ youtube_id: "dQw4w9WgXcQ", instagram_url: null });
    expect(parseVideoLink("instagram.com/reels/Cabc123XYZ_/?igsh=1")).toEqual({ youtube_id: null, instagram_url: "https://www.instagram.com/reel/Cabc123XYZ_/" });
    expect(parseInstagramUrl("https://www.instagram.com/rotanet/")).toBeNull();
    expect(parseVideoLink("https://example.com/video")).toBeNull();
  });
});

describe("return after sign-up", () => {
  it("only sends people back to pages inside the site", () => {
    expect(safeReturnPath("/soru/abc#yorumlar")).toBe("/soru/abc#yorumlar");
    expect(safeReturnPath("//evil.example")).toBeNull();
    expect(safeReturnPath("https://evil.example")).toBeNull();
    expect(safeReturnPath("/auth")).toBeNull();
  });
});

describe("visit source and invite", () => {
  it("reads utm_source, utm_campaign and the invite code", () => {
    expect(readVisit("/", "?utm_source=YouTube&utm_campaign=Turev-1&davet=ab12cd34")).toEqual({ source: "youtube", campaign: "turev-1", invite: "AB12CD34" });
    expect(readVisit("/instagram", "")).toEqual({ source: "instagram", campaign: "", invite: null });
    expect(readVisit("/kesfet", "?davet=<x>")).toEqual({ source: null, campaign: "", invite: null });
  });
  it("builds the short link and the invite link", () => {
    expect(shortUrl("https://x.app", "abc1234")).toBe("https://x.app/s/abc1234");
    expect(inviteUrl("https://x.app", "AB12CD34")).toBe("https://x.app/?davet=AB12CD34");
  });
});
