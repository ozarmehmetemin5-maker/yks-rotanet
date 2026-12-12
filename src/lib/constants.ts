export const EXAMS = ["TYT", "AYT", "Maarif"] as const;
export type Exam = (typeof EXAMS)[number];

export const SUBJECTS = [
  { key: "matematik", label: "Matematik" },
  { key: "fizik", label: "Fizik" },
  { key: "biyoloji", label: "Biyoloji" },
  { key: "geometri", label: "Geometri" },
  { key: "kimya", label: "Kimya" },
] as const;
export type SubjectKey = (typeof SUBJECTS)[number]["key"];

const EXAM_NAMES: Record<Exam, string> = {
  TYT: "Temel Yeterlilik Testi",
  AYT: "Alan Yeterlilik Testleri",
  Maarif: "Türkiye Yüzyılı Maarif Modeli",
};
export function examName(exam: Exam): string {
  return EXAM_NAMES[exam];
}

export function subjectLabel(key: string): string {
  return SUBJECTS.find((s) => s.key === key)?.label ?? key;
}

export function isExam(v: unknown): v is Exam {
  return EXAMS.some((x) => x === v);
}

export function isSubject(v: unknown): v is SubjectKey {
  return SUBJECTS.some((s) => s.key === v);
}

export function timeAgo(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const m = Math.floor(diff / 60000);
  if (m < 1) return "az önce";
  if (m < 60) return `${m} dk önce`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} sa önce`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} gün önce`;
  return new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
}

export function googleSearchUrl(title: string, description?: string | null): string {
  const q = [title, description ?? ""].join(" ").replace(/\s+/g, " ").trim().slice(0, 300);
  return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
}

export const DIFFICULTIES = [
  { key: "easy", label: "Kolay", stars: 1 },
  { key: "slightly_easy", label: "Kolay–Orta", stars: 2 },
  { key: "medium", label: "Orta", stars: 3 },
  { key: "slightly_hard", label: "Orta–Zor", stars: 4 },
  { key: "hard", label: "Zor", stars: 5 },
] as const;
export type Difficulty = (typeof DIFFICULTIES)[number]["key"];
export function isDifficulty(value: unknown): value is Difficulty {
  return DIFFICULTIES.some((d) => d.key === value);
}
