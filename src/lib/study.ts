/** Pure rules for study time, the arena ranking and focus sessions; screens live in the routes. */

export const ARENA_LIMIT = 50;

export type StudySession = { id: string; study_date: string; minutes: number; source: string; note: string; focus_session_id: string | null; created_at: string };
export type ArenaRow = { user_id: string | null; display_name: string; is_sample: boolean; today_minutes: number; week_minutes: number; total_minutes: number };

/** Today's date in Turkey as YYYY-MM-DD; study days follow Turkish time like the database. */
export function istanbulDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Monday of the week the date falls in. */
export function weekStart(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((day + 6) % 7));
}

type Minutes = Pick<StudySession, "study_date" | "minutes">;

export function minutesByDay(sessions: Minutes[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of sessions) out.set(s.study_date, (out.get(s.study_date) ?? 0) + s.minutes);
  return out;
}

export const minutesOn = (sessions: Minutes[], date: string) => minutesByDay(sessions).get(date) ?? 0;
export const totalMinutes = (sessions: Minutes[]) => sessions.reduce((n, s) => n + s.minutes, 0);

const DAY_LABELS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
export type DayBar = { date: string; label: string; minutes: number };

/** Monday to Sunday of the current week. */
export function weekBars(sessions: Minutes[], today: string): DayBar[] {
  const start = weekStart(today);
  const days = minutesByDay(sessions);
  return DAY_LABELS.map((label, i) => {
    const date = addDays(start, i);
    return { date, label, minutes: days.get(date) ?? 0 };
  });
}

export const weekMinutes = (sessions: Minutes[], today: string) => weekBars(sessions, today).reduce((n, d) => n + d.minutes, 0);

/** Consecutive study days ending today; a day without study yet today does not break yesterday's run. */
export function streak(sessions: Minutes[], today: string): number {
  const days = minutesByDay(sessions);
  let cursor = days.get(today) ? today : addDays(today, -1);
  let run = 0;
  while (days.get(cursor)) {
    run += 1;
    cursor = addDays(cursor, -1);
  }
  return run;
}

/** Days on which the daily goal was reached. */
export function goalDays(sessions: Minutes[], goal: number): number {
  return [...minutesByDay(sessions).values()].filter((m) => m >= goal).length;
}

/** 135 -> "2 sa 15 dk". */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h ? (m ? `${h} sa ${m} dk` : `${h} sa`) : `${m} dk`;
}

export const PERIODS = [
  { key: "gunluk", label: "Günlük" },
  { key: "haftalik", label: "Haftalık" },
  { key: "genel", label: "Genel" },
] as const;
export type Period = (typeof PERIODS)[number]["key"];
export function isPeriod(v: unknown): v is Period {
  return PERIODS.some((p) => p.key === v);
}

export type RankedRow = ArenaRow & { rank: number; minutes: number };
const periodMinutes = (row: ArenaRow, period: Period) => (period === "gunluk" ? row.today_minutes : period === "haftalik" ? row.week_minutes : row.total_minutes);

/** Orders by the period's minutes; sample rows only join when asked, and ties keep real students first. */
export function rankArena(rows: ArenaRow[], period: Period, withSamples: boolean): RankedRow[] {
  return rows
    .filter((r) => withSamples || !r.is_sample)
    .map((r) => ({ ...r, minutes: periodMinutes(r, period) }))
    .sort((a, b) => b.minutes - a.minutes || Number(a.is_sample) - Number(b.is_sample) || a.display_name.localeCompare(b.display_name, "tr"))
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

/** Most members a friend group holds; the database function `join_arena_group` enforces it. */
export const GROUP_LIMIT = 20;

/** Friend-group ranking by this week's minutes; equal minutes share the order by name. */
export function rankGroup<T extends { display_name: string; week_minutes: number }>(members: T[]): Array<T & { rank: number }> {
  return [...members].sort((a, b) => b.week_minutes - a.week_minutes || a.display_name.localeCompare(b.display_name, "tr")).map((m, i) => ({ ...m, rank: i + 1 }));
}

export const realCount = (rows: ArenaRow[]) => rows.filter((r) => !r.is_sample).length;

/** 3725 -> "1:02:05", 125 -> "02:05". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const pad = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

export type PomodoroTimer = {
  session_id: string; phase: "work" | "break"; status: "idle" | "running" | "paused" | "done";
  duration_seconds: number; elapsed_seconds: number; running_since: string | null; server_now: string;
};
export type PomodoroAction = "sync" | "start" | "pause" | "resume" | "reset";
export const POMODORO_WORK = [25, 50] as const;
export const POMODORO_BREAK = [5, 10] as const;

/** Uses server time; paused time and background timer throttling never add extra minutes. */
export function pomodoroRemaining(timer: PomodoroTimer, now: number): number {
  if (timer.status === "done") return 0;
  const running = timer.status === "running" && timer.running_since
    ? Math.max(0, (now - Date.parse(timer.running_since)) / 1000) : 0;
  return Math.max(0, Math.ceil(timer.duration_seconds - timer.elapsed_seconds - running));
}
