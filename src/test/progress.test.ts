import { describe, expect, it } from "vitest";
import { daysUntil, earnedBadges, levelOf, longestStreak, pointsOf, streakAtRisk, weekChange, YKS_DATE } from "@/lib/progress";

const s = (study_date: string, minutes: number) => ({ study_date, minutes });
const none = { solved: 0, questions: 0, trials: 0, minutes: 0, longestStreak: 0 };

describe("progress", () => {
  it("counts the days left to the 2027 YKS", () => {
    expect(YKS_DATE).toBe("2027-06-19");
    expect(daysUntil(YKS_DATE, "2027-06-18")).toBe(1);
    expect(daysUntil(YKS_DATE, "2026-12-20")).toBe(181);
  });
  it("gives 10 points per solution", () => {
    expect(pointsOf({ ...none, solved: 3 })).toBe(30);
    expect(pointsOf({ solved: 1, questions: 1, trials: 1, minutes: 95, longestStreak: 0 })).toBe(10 + 5 + 20 + 9);
  });
  it("climbs Başlangıç, Çalışkan, Uzman, Usta and reports points to the next level", () => {
    expect(levelOf(0)).toMatchObject({ name: "Başlangıç", remaining: 250 });
    expect(levelOf(250).name).toBe("Çalışkan");
    expect(levelOf(700)).toMatchObject({ name: "Çalışkan", remaining: 50, next: { name: "Uzman" } });
    expect(levelOf(5000)).toMatchObject({ name: "Usta", next: null, progress: 1 });
  });
  it("awards badges for first solution, first trial, 7-day streak and 50 questions", () => {
    expect(earnedBadges(none)).toEqual([]);
    expect(earnedBadges({ ...none, solved: 1, trials: 1 })).toEqual(["ilk-cozum", "ilk-deneme"]);
    expect(earnedBadges({ ...none, solved: 50, longestStreak: 7 })).toEqual(["ilk-cozum", "seri-7", "soru-50"]);
  });
  it("keeps the longest streak even after it breaks", () => {
    expect(longestStreak([s("2026-12-01", 10), s("2026-12-02", 10), s("2026-12-03", 10), s("2026-12-10", 10)])).toBe(3);
  });
  it("compares this week with last week as a percentage", () => {
    const sessions = [s("2026-12-08", 100), s("2026-12-15", 150)];
    expect(weekChange(sessions, "2026-12-16")).toEqual({ thisWeek: 150, lastWeek: 100, percent: 50 });
    expect(weekChange([s("2026-12-15", 30)], "2026-12-16").percent).toBeNull();
  });
  it("warns about the streak only in the evening and only before today's first study", () => {
    const run = [s("2026-12-19", 30)];
    expect(streakAtRisk(run, "2026-12-20", 20)).toBe(true);
    expect(streakAtRisk(run, "2026-12-20", 10)).toBe(false);
    expect(streakAtRisk([...run, s("2026-12-20", 5)], "2026-12-20", 20)).toBe(false);
    expect(streakAtRisk([], "2026-12-20", 20)).toBe(false);
  });
});

import { patchQuestionCount } from "@/hooks/use-reactions";

describe("optimistic like and save counts", () => {
  it("changes only the tapped question, in lists and details, and never drops below zero", () => {
    const list = { items: [{ id: "a", like_count: 2 }, { id: "b", like_count: 0 }], total: 2 };
    expect(patchQuestionCount(list, "a", "like_count", 1)).toEqual({ items: [{ id: "a", like_count: 3 }, { id: "b", like_count: 0 }], total: 2 });
    expect(patchQuestionCount({ id: "b", like_count: 0 }, "b", "like_count", -1)).toEqual({ id: "b", like_count: 0 });
    const solutions = [{ id: "a", steps: [] }];
    expect(patchQuestionCount(solutions, "a", "like_count", 1)).toEqual(solutions);
  });
});
