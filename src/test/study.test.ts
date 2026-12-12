import { describe, expect, it } from "vitest";
import { packageAllows, PACKAGES, CHAT_SUBJECTS, PACKAGE_PRICE_TL } from "@/lib/constants";
import { addDays, ARENA_LIMIT, clock, focusResult, formatMinutes, goalDays, rankArena, realCount, streak, weekBars, weekStart, type ArenaRow } from "@/lib/study";
import { TRIAL_COUNT } from "@/lib/trials";

const s = (study_date: string, minutes: number) => ({ study_date, minutes });
const row = (name: string, sample: boolean, today: number, week: number, total: number): ArenaRow => ({ user_id: sample ? null : name, display_name: name, is_sample: sample, today_minutes: today, week_minutes: week, total_minutes: total });

describe("packages", () => {
  it("offers three free packages with the combined one marked as most preferred", () => {
    expect(PACKAGES.map((p) => p.name)).toEqual(["Soru Çözüm", "Soru Çözüm + Koçluk", "Sadece Koçluk"]);
    expect(PACKAGES.filter((p) => p.popular).map((p) => p.key)).toEqual(["soru_koc"]);
  });
  it("keeps every package at 0 TL until the owner sets prices", () => {
    expect(PACKAGE_PRICE_TL).toBe(0);
  });
  it("opens question areas, tracking or both by package", () => {
    expect([packageAllows("soru", "sorular"), packageAllows("soru", "sohbet"), packageAllows("soru", "takip")]).toEqual([true, true, false]);
    expect([packageAllows("soru_koc", "sorular"), packageAllows("soru_koc", "takip")]).toEqual([true, true]);
    expect([packageAllows("koc", "sorular"), packageAllows("koc", "takip")]).toEqual([false, true]);
    expect(packageAllows(null, "takip")).toBe(true);
  });
});

describe("study time", () => {
  it("counts the week from Monday to Sunday", () => {
    expect(weekStart("2026-12-12")).toBe("2026-12-07");
    const bars = weekBars([s("2026-12-07", 30), s("2026-12-12", 40), s("2026-12-12", 20), s("2026-12-06", 99)], "2026-12-12");
    expect(bars.map((b) => b.minutes)).toEqual([30, 0, 0, 0, 0, 60, 0]);
  });
  it("counts consecutive study days and keeps yesterday's run until today is missed", () => {
    const days = [s("2026-12-10", 10), s("2026-12-11", 10), s("2026-12-12", 10)];
    expect(streak(days, "2026-12-12")).toBe(3);
    expect(streak(days, "2026-12-13")).toBe(3);
    expect(streak(days, "2026-12-14")).toBe(0);
    expect(streak([s("2026-12-09", 10), s("2026-12-11", 10)], "2026-12-11")).toBe(1);
  });
  it("counts the days that reached the daily goal", () => {
    expect(goalDays([s("2026-12-10", 60), s("2026-12-10", 60), s("2026-12-11", 119)], 120)).toBe(1);
  });
  it("formats minutes and clocks", () => {
    expect([formatMinutes(45), formatMinutes(120), formatMinutes(135)]).toEqual(["45 dk", "2 sa", "2 sa 15 dk"]);
    expect([clock(125), clock(3725)]).toEqual(["02:05", "1:02:05"]);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("arena ranking", () => {
  const rows = [row("Ali", false, 30, 300, 900), row("Ece", false, 90, 100, 500), row("Örnek 01", true, 90, 400, 2000)];
  it("allows at most 50 students", () => {
    expect(ARENA_LIMIT).toBe(50);
  });
  it("ranks by the chosen period", () => {
    expect(rankArena(rows, "gunluk", false).map((r) => [r.rank, r.display_name])).toEqual([[1, "Ece"], [2, "Ali"]]);
    expect(rankArena(rows, "haftalik", false).map((r) => r.display_name)).toEqual(["Ali", "Ece"]);
    expect(rankArena(rows, "genel", false).map((r) => r.minutes)).toEqual([900, 500]);
  });
  it("keeps sample rows out unless asked, labelled, and behind real students on ties", () => {
    expect(realCount(rows)).toBe(2);
    const mixed = rankArena(rows, "gunluk", true);
    expect(mixed.map((r) => [r.display_name, r.is_sample])).toEqual([["Ece", false], ["Örnek 01", true], ["Ali", false]]);
  });
});

describe("focus sessions", () => {
  it("separates total time from real focus time", () => {
    expect(focusResult(25 * 60_000, 4 * 60_000 + 30_000)).toEqual({ elapsed_seconds: 1500, focused_seconds: 1230, minutes: 20 });
    expect(focusResult(50_000, 0).minutes).toBe(0);
    expect(focusResult(10_000, 20_000).focused_seconds).toBe(0);
  });
});

describe("tracking and chat lists", () => {
  it("tracks 20 trials per area", () => {
    expect(TRIAL_COUNT).toBe(20);
  });
  it("offers the ten chat subjects", () => {
    expect(CHAT_SUBJECTS.map((x) => x.label)).toEqual(["Matematik", "Geometri", "Fizik", "Kimya", "Biyoloji", "Türkçe", "Tarih", "Coğrafya", "Felsefe", "Din Kültürü"]);
  });
});
