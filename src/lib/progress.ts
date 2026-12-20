/** Pure rules for points, levels, badges, the weekly comparison and the YKS countdown; screens live in progress-panels.tsx. */
import { addDays, minutesByDay, streak, weekMinutes, weekStart, type StudySession } from "./study";

type Minutes = Pick<StudySession, "study_date" | "minutes">;

/** First day of the 2027 YKS (TYT); AYT follows the next day. Source: ÖSYM 2027 exam calendar. */
export const YKS_DATE = "2027-06-19";

/** Whole days from `today` to `target` (both YYYY-MM-DD); negative once the day has passed. */
export function daysUntil(target: string, today: string): number {
  return Math.round((Date.parse(`${target}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

export const POINTS = { solution: 10, question: 5, trial: 20, minutesPerPoint: 10 } as const;
export type ProgressCounts = { solved: number; questions: number; trials: number; minutes: number; longestStreak: number };

export function pointsOf(c: ProgressCounts): number {
  return c.solved * POINTS.solution + c.questions * POINTS.question + c.trials * POINTS.trial + Math.floor(c.minutes / POINTS.minutesPerPoint);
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

/** The longest run of consecutive study days ever, so a badge stays once it is earned. */
export function longestStreak(sessions: Minutes[]): number {
  const days = [...minutesByDay(sessions).keys()].sort();
  let best = 0, run = 0, prev = "";
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export const BADGES = [
  { id: "ilk-cozum", name: "İlk çözüm", text: "İlk çözümünü ekledin.", earned: (c: ProgressCounts) => c.solved >= 1 },
  { id: "ilk-paylasim", name: "İlk paylaşım", text: "İlk sorunu paylaştın.", earned: (c: ProgressCounts) => c.questions >= 1 },
  { id: "ilk-deneme", name: "İlk deneme", text: "İlk denemeni kaydettin.", earned: (c: ProgressCounts) => c.trials >= 1 },
  { id: "seri-7", name: "7 gün seri", text: "7 gün üst üste çalıştın.", earned: (c: ProgressCounts) => c.longestStreak >= 7 },
  { id: "saat-10", name: "10 saat", text: "Toplam 10 saat çalıştın.", earned: (c: ProgressCounts) => c.minutes >= 600 },
  { id: "soru-50", name: "50 soru", text: "50 soruya çözüm ekledin.", earned: (c: ProgressCounts) => c.solved >= 50 },
] as const;
export type BadgeId = (typeof BADGES)[number]["id"];

export function earnedBadges(c: ProgressCounts): BadgeId[] {
  return BADGES.filter((b) => b.earned(c)).map((b) => b.id);
}

export type WeekChange = { thisWeek: number; lastWeek: number; percent: number | null };

/** This week's minutes against all of last week; no percentage while last week is empty. */
export function weekChange(sessions: Minutes[], today: string): WeekChange {
  const thisWeek = weekMinutes(sessions, today);
  const lastWeek = weekMinutes(sessions, addDays(weekStart(today), -1));
  return { thisWeek, lastWeek, percent: lastWeek ? Math.round(((thisWeek - lastWeek) / lastWeek) * 100) : null };
}

/** Hour of the day in Turkey, 0-23. */
export function istanbulHour(now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", hour12: false }).format(now)) % 24;
}

/** In the evening, a running streak with no study yet today is about to break. */
export function streakAtRisk(sessions: Minutes[], today: string, hour: number): boolean {
  return hour >= 18 && streak(sessions, today) > 0 && !minutesByDay(sessions).get(today);
}
