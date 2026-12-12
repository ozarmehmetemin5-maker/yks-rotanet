/** Pure rules for the subject stopwatches, allowed tools and the live study group of Odak Modu. */
import { z } from "zod";
import { formatMinutes, istanbulDate, type FocusSession } from "./study";

/** Colour keys map to the --subject-N tokens in styles.css. */
export const SUBJECT_COLORS = ["1", "2", "3", "4", "5", "6", "7", "8"] as const;
export type SubjectColor = (typeof SUBJECT_COLORS)[number];
export type Subject = { name: string; color: SubjectColor; custom?: boolean };
export const subjectColor = (key: string) => `var(--subject-${(SUBJECT_COLORS as readonly string[]).includes(key) ? key : "1"})`;

export const DEFAULT_SUBJECTS: Subject[] = [
  { name: "TYT Matematik", color: "1" },
  { name: "Türkçe", color: "2" },
  { name: "Fizik", color: "3" },
  { name: "Kimya", color: "4" },
  { name: "Geometri", color: "5" },
];
export const MAX_SUBJECTS = 20;
export const MAX_LINKS = 10;

export const TOOLS = [
  { key: "hesap", label: "Hesap Makinesi", hint: "Odak ekranının içinde açılır." },
  { key: "sozluk", label: "Sözlük", hint: "TDK Sözlük yeni sekmede açılır." },
  { key: "ozet", label: "Konu Özeti", hint: "Kendi yazdığın özet notların." },
  { key: "belge", label: "PDF / Not Görüntüleyici", hint: "Cihazındaki PDF ya da görseli açar." },
] as const;
export type ToolKey = (typeof TOOLS)[number]["key"];
export const DICTIONARY_URL = "https://sozluk.gov.tr/";

/** Only https addresses become shortcuts; "site.com" is completed to https://site.com. */
export function safeLink(text: string): string | null {
  const raw = text.trim();
  if (!raw || raw.length > 300 || /\s/.test(raw)) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    return url.protocol === "https:" && url.hostname.includes(".") ? url.href : null;
  } catch {
    return null;
  }
}

export type FocusLink = { name: string; url: string };
export type FocusSettings = { subjects: Subject[]; links: FocusLink[]; tools: string[]; note: string };
export const EMPTY_SETTINGS: FocusSettings = { subjects: [], links: [], tools: TOOLS.map((t) => t.key), note: "" };

const settingsSchema = z.object({
  subjects: z.array(z.object({ name: z.string().trim().min(1).max(40), color: z.enum(SUBJECT_COLORS) })).max(MAX_SUBJECTS).catch([]),
  links: z.array(z.object({ name: z.string().trim().min(1).max(30), url: z.string().refine((u) => safeLink(u) !== null) })).max(MAX_LINKS).catch([]),
  tools: z.array(z.string()).max(10).catch(EMPTY_SETTINGS.tools),
  note: z.string().max(4000).catch(""),
});
/** Saved settings are re-checked on read, so a broken row falls back instead of breaking the page. */
export function parseSettings(row: unknown): FocusSettings {
  const parsed = settingsSchema.safeParse(row ?? {});
  return parsed.success ? parsed.data : EMPTY_SETTINGS;
}

const same = (a: string, b: string) => a.trim().toLocaleLowerCase("tr") === b.trim().toLocaleLowerCase("tr");
/** Ready-made subjects first, then the student's own; a repeated name is listed once. */
export function allSubjects(custom: Subject[]): Subject[] {
  const out: Subject[] = [...DEFAULT_SUBJECTS];
  for (const s of custom) if (!out.some((o) => same(o.name, s.name))) out.push({ ...s, custom: true });
  return out;
}
export function subjectError(name: string, custom: Subject[]): string | null {
  const n = name.trim();
  if (!n) return "Ders adını yaz.";
  if (n.length > 40) return "Ders adı en fazla 40 karakter olabilir.";
  if (allSubjects(custom).some((s) => same(s.name, n))) return "Bu ders zaten listede.";
  if (custom.length >= MAX_SUBJECTS) return `En fazla ${MAX_SUBJECTS} ders ekleyebilirsin.`;
  return null;
}

type Timed = Pick<FocusSession, "started_at" | "focused_seconds" | "subject_name" | "distraction_count">;
const dayOf = (s: Pick<FocusSession, "started_at">) => istanbulDate(new Date(s.started_at));
export const daySeconds = (sessions: Timed[], date: string) => sessions.reduce((n, s) => (dayOf(s) === date ? n + s.focused_seconds : n), 0);
export const dayViolations = (sessions: Timed[], date: string) => sessions.reduce((n, s) => (dayOf(s) === date ? n + s.distraction_count : n), 0);
/** Seconds per subject name on one day. */
export function subjectSeconds(sessions: Timed[], date: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of sessions) if (dayOf(s) === date && s.subject_name) out.set(s.subject_name, (out.get(s.subject_name) ?? 0) + s.focused_seconds);
  return out;
}

/** 3725 -> "01:02:05". */
export function clockFull(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** Whole percent of the daily goal, capped at 100. */
export function goalPercent(seconds: number, goalMinutes: number): number {
  if (goalMinutes <= 0) return 0;
  return Math.min(100, Math.floor((seconds / (goalMinutes * 60)) * 100));
}

export function compareYesterday(todaySeconds: number, yesterdaySeconds: number): string {
  if (!yesterdaySeconds) return "Dün odak kaydın yok.";
  const diff = Math.round((todaySeconds - yesterdaySeconds) / 60);
  if (diff === 0) return "Dünle aynı süredesin.";
  return diff > 0 ? `Dünden ${formatMinutes(diff)} fazla` : `Dünden ${formatMinutes(-diff)} az`;
}

export type GroupStatus = "studying" | "break" | "offline";
export type GroupRow = { user_id: string; display_name: string; today_seconds: number; status: GroupStatus; subject_name: string };
export const groupStatus = (v: string): GroupStatus => (v === "studying" || v === "break" ? v : "offline");
/** Most study time today first; equal times are ordered by name. */
export function rankGroup(rows: GroupRow[]): GroupRow[] {
  return [...rows].sort((a, b) => b.today_seconds - a.today_seconds || a.display_name.localeCompare(b.display_name, "tr"));
}

/** Leaving the page counts as a violation only while the stopwatch runs and no allowed tool was just opened. */
export function isViolation(running: boolean, allowedAway: boolean): boolean {
  return running && !allowedAway;
}

/** Four-operation calculator with brackets; returns null for anything it cannot work out. */
export function calculate(input: string): number | null {
  const text = input.replace(/\s+/g, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/,/g, ".");
  if (!text || text.length > 80 || !/^[0-9+\-*/().]+$/.test(text)) return null;
  let i = 0;
  const fail = new Error("x");
  const factor = (): number => {
    if (text[i] === "-") { i += 1; return -factor(); }
    if (text[i] === "+") { i += 1; return factor(); }
    if (text[i] === "(") {
      i += 1;
      const v = expr();
      if (text[i] !== ")") throw fail;
      i += 1;
      return v;
    }
    const m = /^\d+(\.\d+)?|^\.\d+/.exec(text.slice(i));
    if (!m) throw fail;
    i += m[0].length;
    return Number(m[0]);
  };
  const term = (): number => {
    let v = factor();
    while (text[i] === "*" || text[i] === "/") {
      const op = text[i];
      i += 1;
      const r = factor();
      v = op === "*" ? v * r : v / r;
    }
    return v;
  };
  const expr = (): number => {
    let v = term();
    while (text[i] === "+" || text[i] === "-") {
      const op = text[i];
      i += 1;
      const r = term();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  };
  try {
    const v = expr();
    return i === text.length && Number.isFinite(v) ? Number(v.toPrecision(12)) : null;
  } catch {
    return null;
  }
}
export const formatResult = (v: number) => String(v).replace(".", ",");
