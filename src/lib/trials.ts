import { z } from "zod";
import type { Exam, SubjectKey } from "./constants";

/** Pure rules for the trial exam tracker (Deneme Takibi); screens live in components/trial-panels.tsx. */

export const TRIAL_COUNT = 20;
/** Row used for mistakes that are not tied to a topic, and for sections without a topic list. */
export const GENERAL_TOPIC = "Genel";

export const TRACK_KEYS = ["ayt-fen", "tyt-fen", "tyt-geometri", "tyt-genel", "ayt-genel"] as const;
export type TrackKey = (typeof TRACK_KEYS)[number];
/** `subject` ties a section to the topic list; sections without it only have the general row. */
export type TrialSection = { key: string; label: string; questions: number; subject?: SubjectKey };
export type TrialTrack = { key: TrackKey; label: string; exam: Exam; sections: TrialSection[] };

const s = (key: SubjectKey, label: string, questions: number): TrialSection => ({ key, label, questions, subject: key });

/** Keys must match the `track` check constraint on `trial_exams`. */
export const TRACKS: TrialTrack[] = [
  { key: "ayt-fen", label: "AYT Fen", exam: "AYT", sections: [s("fizik", "Fizik", 14), s("kimya", "Kimya", 13), s("biyoloji", "Biyoloji", 13)] },
  { key: "tyt-fen", label: "TYT Fen", exam: "TYT", sections: [s("fizik", "Fizik", 7), s("kimya", "Kimya", 7), s("biyoloji", "Biyoloji", 6)] },
  { key: "tyt-geometri", label: "TYT Geometri", exam: "TYT", sections: [s("geometri", "Geometri", 10)] },
  {
    key: "tyt-genel",
    label: "TYT Genel",
    exam: "TYT",
    sections: [{ key: "turkce", label: "Türkçe", questions: 40 }, { key: "sosyal", label: "Sosyal", questions: 20 }, s("matematik", "Matematik", 30), s("geometri", "Geometri", 10), s("fizik", "Fizik", 7), s("kimya", "Kimya", 7), s("biyoloji", "Biyoloji", 6)],
  },
  { key: "ayt-genel", label: "AYT Genel", exam: "AYT", sections: [s("matematik", "Matematik", 30), s("geometri", "Geometri", 10), s("fizik", "Fizik", 14), s("kimya", "Kimya", 13), s("biyoloji", "Biyoloji", 13)] },
];

export function isTrack(v: unknown): v is TrackKey {
  return TRACK_KEYS.some((k) => k === v);
}
export function trackOf(key: TrackKey): TrialTrack {
  const found = TRACKS.find((t) => t.key === key) ?? TRACKS[0];
  if (!found) throw new Error("no tracks");
  return found;
}
export const questionCount = (track: TrialTrack) => track.sections.reduce((sum, x) => sum + x.questions, 0);

/** section key -> topic name -> [wrong, blank] */
export type Marks = Record<string, Record<string, [number, number]>>;
export type Trial = { position: number; publisher: string; exam_date: string | null; duration_minutes: number | null; errors: Marks };

const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** Reads stored marks defensively and drops empty rows. */
export function parseMarks(value: unknown): Marks {
  const out: Marks = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  for (const [section, topics] of Object.entries(value)) {
    if (!topics || typeof topics !== "object" || Array.isArray(topics)) continue;
    const row: Record<string, [number, number]> = {};
    for (const [topic, pair] of Object.entries(topics)) {
      if (!Array.isArray(pair)) continue;
      const wrong = count(pair[0]), blank = count(pair[1]);
      if (wrong + blank > 0) row[topic.slice(0, 80)] = [wrong, blank];
    }
    if (Object.keys(row).length) out[section] = row;
  }
  return out;
}

/** Net = soru sayısı − yanlış × 1,25 − boş. */
export function netOf(questions: number, wrong: number, blank: number): number {
  return questions - wrong * 1.25 - blank;
}

export type SectionTotal = { key: string; label: string; questions: number; wrong: number; blank: number; net: number };
export type TrialTotal = { sections: SectionTotal[]; questions: number; wrong: number; blank: number; errors: number; net: number };

export function trialTotals(track: TrialTrack, marks: Marks): TrialTotal {
  const sections = track.sections.map((x) => {
    let wrong = 0, blank = 0;
    for (const [w, b] of Object.values(marks[x.key] ?? {})) {
      wrong += w;
      blank += b;
    }
    // A section never holds more mistakes than questions.
    wrong = Math.min(wrong, x.questions);
    blank = Math.min(blank, x.questions - wrong);
    return { key: x.key, label: x.label, questions: x.questions, wrong, blank, net: netOf(x.questions, wrong, blank) };
  });
  const wrong = sections.reduce((n, x) => n + x.wrong, 0);
  const blank = sections.reduce((n, x) => n + x.blank, 0);
  const questions = questionCount(track);
  return { sections, questions, wrong, blank, errors: wrong + blank, net: netOf(questions, wrong, blank) };
}

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

export type Averages = { count: number; wrong: number; blank: number; errors: number; net: number; minutes: number | null; sections: { wrong: number; blank: number; net: number }[] };

export function averages(track: TrialTrack, trials: Trial[]): Averages {
  const totals = trials.map((t) => trialTotals(track, t.errors));
  const minutes = trials.flatMap((t) => (t.duration_minutes === null ? [] : [t.duration_minutes]));
  return {
    count: trials.length,
    wrong: mean(totals.map((t) => t.wrong)),
    blank: mean(totals.map((t) => t.blank)),
    errors: mean(totals.map((t) => t.errors)),
    net: mean(totals.map((t) => t.net)),
    minutes: minutes.length ? mean(minutes) : null,
    sections: track.sections.map((_, i) => ({ wrong: mean(totals.map((t) => t.sections[i]?.wrong ?? 0)), blank: mean(totals.map((t) => t.sections[i]?.blank ?? 0)), net: mean(totals.map((t) => t.sections[i]?.net ?? 0)) })),
  };
}

export type Progress = { last: Trial; lastNet: number; netChange: number | null; minutesChange: number | null };

/** The latest trial against the one before it. */
export function progress(track: TrialTrack, trials: Trial[]): Progress | null {
  const sorted = [...trials].sort((a, b) => a.position - b.position);
  const last = sorted[sorted.length - 1];
  if (!last) return null;
  const prev = sorted[sorted.length - 2];
  const lastNet = trialTotals(track, last.errors).net;
  return {
    last,
    lastNet,
    netChange: prev ? lastNet - trialTotals(track, prev.errors).net : null,
    minutesChange: prev && prev.duration_minutes !== null && last.duration_minutes !== null ? last.duration_minutes - prev.duration_minutes : null,
  };
}

/** Net of one section in every trial, in order, for the per-subject chart. */
export function sectionNets(track: TrialTrack, trials: Trial[], sectionKey: string): { position: number; net: number }[] {
  return [...trials].sort((a, b) => a.position - b.position).map((t) => ({ position: t.position, net: trialTotals(track, t.errors).sections.find((x) => x.key === sectionKey)?.net ?? 0 }));
}

export type TargetGap = { net: number; gap: number; reached: boolean };
/** The latest net against the net the student aims for; gap is what is still missing (0 once reached). */
export function targetGap(track: TrialTrack, trials: Trial[], targetNet: number): TargetGap | null {
  const p = progress(track, trials);
  if (!p) return null;
  return { net: p.lastNet, gap: Math.max(0, targetNet - p.lastNet), reached: p.lastNet >= targetNet };
}

export type TopicError = { section: TrialSection; topic: string; wrong: number; blank: number; total: number };

/** Topics with the most wrong + blank answers across the given trials. */
export function topTopics(track: TrialTrack, trials: Trial[], limit = 8): TopicError[] {
  const rows = new Map<string, TopicError>();
  for (const trial of trials) {
    for (const section of track.sections) {
      for (const [topic, [wrong, blank]] of Object.entries(trial.errors[section.key] ?? {})) {
        const id = `${section.key}|${topic}`;
        const row = rows.get(id) ?? { section, topic, wrong: 0, blank: 0, total: 0 };
        row.wrong += wrong;
        row.blank += blank;
        row.total += wrong + blank;
        rows.set(id, row);
      }
    }
  }
  return [...rows.values()].sort((a, b) => b.total - a.total || b.wrong - a.wrong || a.topic.localeCompare(b.topic, "tr")).slice(0, limit);
}

/** Turkish number text with at most two decimals (30.75 -> "30,75"). */
export function num(v: number): string {
  return (Math.round(v * 100) / 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
}
export const signed = (v: number) => `${v > 0 ? "+" : ""}${num(v)}`;

export function tableHead(track: TrialTrack): string[] {
  const perSection = track.sections.length > 1 ? track.sections.flatMap((x) => [`${x.label} Y`, `${x.label} B`, `${x.label} Net`]) : [];
  return ["Deneme", "Yayın", "Tarih", "Süre (dk)", ...perSection, "Toplam Yanlış", "Toplam Boş", "Toplam Hata", `Net (${questionCount(track)})`];
}

/** One table row per trial slot; empty slots are null. */
export function tableRow(track: TrialTrack, trial: Trial): string[] {
  const t = trialTotals(track, trial.errors);
  const perSection = track.sections.length > 1 ? t.sections.flatMap((x) => [String(x.wrong), String(x.blank), num(x.net)]) : [];
  return [String(trial.position), trial.publisher, trial.exam_date ?? "", trial.duration_minutes === null ? "" : String(trial.duration_minutes), ...perSection, String(t.wrong), String(t.blank), String(t.errors), num(t.net)];
}

export function averageRow(track: TrialTrack, trials: Trial[]): string[] {
  const a = averages(track, trials);
  const perSection = track.sections.length > 1 ? a.sections.flatMap((x) => [num(x.wrong), num(x.blank), num(x.net)]) : [];
  return ["Ortalama", "", "", a.minutes === null ? "" : num(a.minutes), ...perSection, num(a.wrong), num(a.blank), num(a.errors), num(a.net)];
}

/** Semicolon-separated text with a BOM, which Excel opens with Turkish characters and decimal commas intact. */
export function trialsCsv(track: TrialTrack, trials: Trial[]): string {
  const cell = (v: string) => (/[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const byPosition = new Map(trials.map((t) => [t.position, t]));
  const lines = [tableHead(track)];
  for (let i = 1; i <= TRIAL_COUNT; i++) {
    const trial = byPosition.get(i);
    lines.push(trial ? tableRow(track, trial) : [String(i)]);
  }
  if (trials.length) lines.push(averageRow(track, trials));
  return `\uFEFF${lines.map((line) => line.map(cell).join(";")).join("\r\n")}`;
}

/** The text summary sent to the model; null when there is nothing to analyse. */
export function analysisBrief(track: TrialTrack, trials: Trial[], focus?: number): string | null {
  if (!trials.length) return null;
  const sorted = [...trials].sort((a, b) => a.position - b.position);
  const a = averages(track, sorted);
  const p = progress(track, sorted);
  const lines = [
    `Alan: ${track.label} (${questionCount(track)} soru: ${track.sections.map((x) => `${x.label} ${x.questions}`).join(", ")})`,
    "Net = soru sayısı − yanlış × 1,25 − boş",
    "Denemeler:",
    ...sorted.map((t) => {
      const total = trialTotals(track, t.errors);
      const parts = total.sections.map((x) => `${x.label} Y${x.wrong} B${x.blank} net ${num(x.net)}`).join("; ");
      return `D${t.position} | yayın: ${t.publisher || "-"} | tarih: ${t.exam_date ?? "-"} | süre: ${t.duration_minutes ?? "-"} dk | yanlış ${total.wrong}, boş ${total.blank}, net ${num(total.net)} | ${parts}`;
    }),
    `Ortalama: net ${num(a.net)}, yanlış ${num(a.wrong)}, boş ${num(a.blank)}${a.minutes === null ? "" : `, süre ${num(a.minutes)} dk`}`,
  ];
  if (p?.netChange !== null && p?.netChange !== undefined) lines.push(`Son denemede net değişimi: ${signed(p.netChange)}`);
  if (p?.minutesChange !== null && p?.minutesChange !== undefined) lines.push(`Son denemede süre değişimi: ${signed(p.minutesChange)} dk`);
  const top = topTopics(track, sorted, 10);
  if (top.length) lines.push(`En çok hata çıkan konular: ${top.map((x) => `${x.section.label}/${x.topic} Y${x.wrong} B${x.blank}`).join("; ")}`);
  if (focus && sorted.some((t) => t.position === focus)) lines.push(`Odaklanılacak deneme: D${focus}`);
  return lines.join("\n");
}

export const analysisRequestSchema = z.object({
  track: z.enum(TRACK_KEYS),
  studentId: z.string().uuid().optional(),
  position: z.number().int().min(1).max(TRIAL_COUNT).optional(),
});

const tacticList = z.array(z.string().trim().min(1).max(700)).min(1).max(6);
export const tacticsSchema = z.object({ student: tacticList, coach: tacticList });
export type Tactics = z.infer<typeof tacticsSchema>;

export const NO_TRIALS_MESSAGE = "Analiz için önce en az bir deneme kaydet.";
