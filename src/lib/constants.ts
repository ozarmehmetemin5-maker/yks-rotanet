export const EXAMS = ["TYT", "AYT", "Maarif"] as const;
export type Exam = (typeof EXAMS)[number];

export const SUBJECTS = [
  { key: "matematik", label: "Matematik" },
  { key: "fizik", label: "Fizik" },
  { key: "biyoloji", label: "Biyoloji" },
  { key: "geometri", label: "Geometri" },
  { key: "kimya", label: "Kimya" },
  { key: "turkce", label: "Türkçe" },
  { key: "edebiyat", label: "Edebiyat" },
  { key: "tarih", label: "Tarih" },
  { key: "cografya", label: "Coğrafya" },
  { key: "felsefe", label: "Felsefe" },
] as const;
/** Keys must match the `subject` check constraints on `questions` and `topics`. */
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

/** Free packages a student picks on first sign-in; stored on the profile, must match the `package` check constraint. */
export const PACKAGES = [
  { key: "soru", name: "Soru Çözüm", tagline: "Soru odaklı çalışanlar için", popular: false, features: ["Soru çözme", "Soru paylaşma", "Çözümleri görüntüleme", "Soru tartışmalarına katılma"] },
  { key: "soru_koc", name: "Soru Çözüm + Koçluk", tagline: "Hem soru hem koç desteği", popular: true, features: ["Soru Çözüm paketindeki bütün özellikler", "Koç desteği", "Öğrenci takip sistemi", "Koçla çalışma planı"] },
  { key: "koc", name: "Sadece Koçluk", tagline: "Takip ve plan odaklı", popular: false, features: ["Koçluk hizmetleri", "Öğrenci takip ekranı", "Çalışma planı", "Deneme analizi"] },
] as const;
/** Monthly price of every package in TL; the owner sets real prices later, and nothing is charged while it is 0. */
export const PACKAGE_PRICE_TL = 0;
/** Payment methods shown on the profile; none collects money until prices are set and payments are switched on. */
export const PAYMENT_METHODS = ["Banka / kredi kartı", "Havale / EFT"] as const;
export type PackageKey = (typeof PACKAGES)[number]["key"];
export function isPackage(v: unknown): v is PackageKey {
  return PACKAGES.some((p) => p.key === v);
}
export function packageName(v: unknown): string {
  return PACKAGES.find((p) => p.key === v)?.name ?? "Paket seçilmedi";
}
export type PackageArea = "sorular" | "sohbet" | "takip";
const PACKAGE_AREAS: Record<PackageKey, PackageArea[]> = { soru: ["sorular", "sohbet"], soru_koc: ["sorular", "sohbet", "takip"], koc: ["takip"] };
/** Which menu areas a package opens. Packages are a free preference, not a permission: the database rules never depend on them. */
export function packageAllows(pkg: unknown, area: PackageArea): boolean {
  return isPackage(pkg) ? PACKAGE_AREAS[pkg].includes(area) : true;
}

/** Subjects of Rotanet Sohbet; keys must match the `subject` check constraint on `discussion_messages`. */
export const CHAT_SUBJECTS = [
  { key: "matematik", label: "Matematik" },
  { key: "geometri", label: "Geometri" },
  { key: "fizik", label: "Fizik" },
  { key: "kimya", label: "Kimya" },
  { key: "biyoloji", label: "Biyoloji" },
  { key: "turkce", label: "Türkçe" },
  { key: "tarih", label: "Tarih" },
  { key: "cografya", label: "Coğrafya" },
  { key: "felsefe", label: "Felsefe" },
  { key: "din", label: "Din Kültürü" },
] as const;
export type ChatSubject = (typeof CHAT_SUBJECTS)[number]["key"];
export const CHAT_EXAMS = ["TYT", "AYT"] as const;
export type ChatExam = (typeof CHAT_EXAMS)[number];
export function isChatSubject(v: unknown): v is ChatSubject {
  return CHAT_SUBJECTS.some((s) => s.key === v);
}
export function isChatExam(v: unknown): v is ChatExam {
  return CHAT_EXAMS.some((e) => e === v);
}
export function chatSubjectLabel(key: string): string {
  return CHAT_SUBJECTS.find((s) => s.key === key)?.label ?? key;
}
