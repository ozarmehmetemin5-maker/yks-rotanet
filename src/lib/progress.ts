/** Pure rules for points, levels, badges, the weekly comparison and the YKS countdown; screens live in progress-panels.tsx. */
import { addDays, weekMinutes, weekStart, type StudySession } from "./study";

type Minutes = Pick<StudySession, "study_date" | "minutes">;

/** First day of the 2027 YKS (TYT); AYT follows the next day. Source: ÖSYM 2027 exam calendar. */
export const YKS_DATE = "2027-06-19";

/** Whole days from `today` to `target` (both YYYY-MM-DD); negative once the day has passed. */
export function daysUntil(target: string, today: string): number {
  return Math.round((Date.parse(`${target}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** Mirrors the point rules of the database function `progress_of`, which is the one that decides. */
export const POINTS = { solution: 10, question: 5, trial: 20, accepted: 15, solved: 1, daily: 5, invite: 25, minutesPerPoint: 10 } as const;
/** `solved` = solutions added, `solvedQuestions` = questions the student logged as solved, `accepted` = own answers picked as "Çözdü". */
export type ProgressCounts = { solved: number; questions: number; trials: number; minutes: number; accepted: number; solvedQuestions: number; daily: number; invites: number };

export function pointsOf(c: ProgressCounts): number {
  return c.solved * POINTS.solution + c.questions * POINTS.question + c.trials * POINTS.trial + Math.floor(c.minutes / POINTS.minutesPerPoint) + c.accepted * POINTS.accepted + c.solvedQuestions * POINTS.solved + c.daily * POINTS.daily + c.invites * POINTS.invite;
}

export const LEVELS = [
  { name: "Başlangıç", at: 0 },
  { name: "Çalışkan", at: 250 },
  { name: "Uzman", at: 750 },
  { name: "Usta", at: 2000 },
] as const;

export type Level = { index: number; name: string; next: { name: string; at: number } | null; remaining: number; progress: number };

export function levelOf(points: number): Level {
  let index = 0;
  LEVELS.forEach((l, i) => { if (points >= l.at) index = i; });
  const current = LEVELS[index] ?? LEVELS[0];
  const next = LEVELS[index + 1] ?? null;
  return {
    index,
    name: current.name,
    next: next ? { name: next.name, at: next.at } : null,
    remaining: next ? next.at - points : 0,
    progress: next ? (points - current.at) / (next.at - current.at) : 1,
  };
}

/** Names of the badges the database awards (`award_badges`); ids must match the ones it writes to `user_badges`. */
export const BADGES = [
  { id: "ilk-cozum", name: "İlk çözüm", text: "İlk çözümünü ekledin." },
  { id: "ilk-paylasim", name: "İlk paylaşım", text: "İlk sorunu paylaştın." },
  { id: "ilk-deneme", name: "İlk deneme", text: "İlk denemeni kaydettin." },
  { id: "cozum-secildi", name: "Çözdü", text: "Bir cevabın en iyi çözüm seçildi." },
  { id: "seri-7", name: "7 gün seri", text: "7 gün üst üste günlük soru hedefini tamamladın." },
  { id: "saat-10", name: "10 saat", text: "Toplam 10 saat çalıştın." },
  { id: "soru-50", name: "50 soru", text: "50 soruya çözüm ekledin." },
  { id: "arena-ilk3", name: "Arena ilk 3", text: "Bir haftayı arenada ilk üçte bitirdin." },
  { id: "davet", name: "Davet", text: "Davetle katılan arkadaşın ilk sorusunu çözdü." },
] as const;
export type BadgeId = (typeof BADGES)[number]["id"];
export const badgeName = (id: string) => BADGES.find((b) => b.id === id)?.name ?? id;

export type ServerProgress = { counts: ProgressCounts; points: number; goal: number; solvedToday: number; weekSolved: number; lastWeekSolved: number; streak: number; longestStreak: number; dailyDone: boolean; badges: string[] };
export const EMPTY_PROGRESS: ServerProgress = { counts: { solved: 0, questions: 0, trials: 0, minutes: 0, accepted: 0, solvedQuestions: 0, daily: 0, invites: 0 }, points: 0, goal: 20, solvedToday: 0, weekSolved: 0, lastWeekSolved: 0, streak: 0, longestStreak: 0, dailyDone: false, badges: [] };

const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const record = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Reads the `my_progress` / `log_solved` answer defensively. */
export function parseProgress(value: unknown): ServerProgress {
  const p = record(value), c = record(p["counts"]);
  const badges = Array.isArray(p["badges"]) ? p["badges"].flatMap((b) => { const id = record(b)["badge"]; return typeof id === "string" ? [id] : []; }) : [];
  return {
    counts: { solved: int(c["solutions"]), questions: int(c["questions"]), trials: int(c["trials"]), minutes: int(c["minutes"]), accepted: int(c["accepted"]), solvedQuestions: int(c["solved"]), daily: int(c["daily"]), invites: int(c["invites"]) },
    points: int(p["points"]),
    goal: int(p["goal"]) || 20,
    solvedToday: int(p["solved_today"]),
    weekSolved: int(p["week_solved"]),
    lastWeekSolved: int(p["last_week_solved"]),
    streak: int(p["streak"]),
    longestStreak: int(p["longest_streak"]),
    dailyDone: p["daily_done"] === true,
    badges,
  };
}

/** Percentage change between two weekly totals; null while last week is empty. */
export function percentChange(thisWeek: number, lastWeek: number): number | null {
  return lastWeek ? Math.round(((thisWeek - lastWeek) / lastWeek) * 100) : null;
}

export type WeekChange = { thisWeek: number; lastWeek: number; percent: number | null };

/** This week's minutes against all of last week; no percentage while last week is empty. */
export function weekChange(sessions: Minutes[], today: string): WeekChange {
  const thisWeek = weekMinutes(sessions, today);
  const lastWeek = weekMinutes(sessions, addDays(weekStart(today), -1));
  return { thisWeek, lastWeek, percent: percentChange(thisWeek, lastWeek) };
}

/** Hour of the day in Turkey, 0-23. */
export function istanbulHour(now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", hour12: false }).format(now)) % 24;
}

/** In the evening, a running streak whose daily question goal is still open is about to break. */
export function streakAtRisk(streak: number, solvedToday: number, goal: number, hour: number): boolean {
  return hour >= 18 && streak > 0 && solvedToday < goal;
}

/** Share of the daily goal reached, never capped: 250 of 200 is 125. */
export function goalPercent(done: number, goal: number): number {
  return goal > 0 ? Math.round((Math.max(0, done) / goal) * 100) : 0;
}

/** "open" below the goal, "done" exactly on it, "over" once it is passed. */
export function goalState(done: number, goal: number): "open" | "done" | "over" {
  return done > goal ? "over" : done === goal && goal > 0 ? "done" : "open";
}
