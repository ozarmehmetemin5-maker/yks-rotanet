import { describe, expect, it } from "vitest";
import { goalPercent, goalState, BADGES, daysUntil, levelOf, parseProgress, percentChange, pointsOf, streakAtRisk, weekChange, YKS_DATE } from "@/lib/progress";

const s = (study_date: string, minutes: number) => ({ study_date, minutes });
const none = { solved: 0, questions: 0, trials: 0, minutes: 0, accepted: 0, solvedQuestions: 0, daily: 0, invites: 0 };

describe("progress", () => {
  it("counts the days left to the 2027 YKS", () => {
    expect(YKS_DATE).toBe("2027-06-19");
    expect(daysUntil(YKS_DATE, "2027-06-18")).toBe(1);
    expect(daysUntil(YKS_DATE, "2026-12-20")).toBe(181);
  });
  it("gives 10 points per solution", () => {
    expect(pointsOf({ ...none, solved: 3 })).toBe(30);
    expect(pointsOf({ ...none, solved: 1, questions: 1, trials: 1, minutes: 95 })).toBe(10 + 5 + 20 + 9);
  });
  it("gives 15 points for a chosen answer and 1 point per solved question", () => {
    expect(pointsOf({ ...none, accepted: 2, solvedQuestions: 30 })).toBe(30 + 30);
  });
  it("gives 5 points for the question of the day and 25 for an invite that solved a question", () => {
    expect(pointsOf({ ...none, daily: 3, invites: 2 })).toBe(15 + 50);
  });
  it("climbs Başlangıç, Çalışkan, Uzman, Usta and reports points to the next level", () => {
    expect(levelOf(0)).toMatchObject({ name: "Başlangıç", remaining: 250 });
    expect(levelOf(250).name).toBe("Çalışkan");
    expect(levelOf(700)).toMatchObject({ name: "Çalışkan", remaining: 50, next: { name: "Uzman" } });
    expect(levelOf(5000)).toMatchObject({ name: "Usta", next: null, progress: 1 });
  });
  it("names the badges the database awards and reads its progress answer", () => {
    expect(BADGES.map((b) => b.id)).toEqual(["ilk-cozum", "ilk-paylasim", "ilk-deneme", "cozum-secildi", "seri-7", "saat-10", "soru-50", "arena-ilk3", "davet"]);
    const p = parseProgress({ counts: { solutions: 2, questions: 1, trials: 0, minutes: 95, accepted: 1, solved: 12, daily: 1, invites: 1 }, points: 91, goal: 25, solved_today: 12, week_solved: 40, last_week_solved: 20, streak: 3, longest_streak: 7, badges: [{ badge: "ilk-cozum", earned_at: "x" }] });
    expect(p).toMatchObject({ points: 91, goal: 25, solvedToday: 12, streak: 3, longestStreak: 7, badges: ["ilk-cozum"] });
    expect(pointsOf(p.counts)).toBe(p.points);
    expect(parseProgress(null)).toMatchObject({ points: 0, goal: 20, badges: [] });
    expect(percentChange(40, 20)).toBe(100);
    expect(percentChange(5, 0)).toBeNull();
  });
  it("compares this week with last week as a percentage", () => {
    const sessions = [s("2026-12-08", 100), s("2026-12-15", 150)];
    expect(weekChange(sessions, "2026-12-16")).toEqual({ thisWeek: 150, lastWeek: 100, percent: 50 });
    expect(weekChange([s("2026-12-15", 30)], "2026-12-16").percent).toBeNull();
  });
  it("warns about the streak only in the evening and only while today's question goal is open", () => {
    expect(streakAtRisk(4, 5, 20, 20)).toBe(true);
    expect(streakAtRisk(4, 5, 20, 10)).toBe(false);
    expect(streakAtRisk(4, 20, 20, 20)).toBe(false);
    expect(streakAtRisk(0, 0, 20, 20)).toBe(false);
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

describe("daily goal percentage", () => {
  it("is not capped at 100", () => {
    expect(goalPercent(250, 200)).toBe(125);
    expect(goalPercent(400, 200)).toBe(200);
    expect(goalPercent(100, 200)).toBe(50);
  });

  it("is over only once the goal is passed", () => {
    expect(goalState(199, 200)).toBe("open");
    expect(goalState(200, 200)).toBe("done");
    expect(goalState(201, 200)).toBe("over");
  });
});
