import type { Exam, SubjectKey } from "./constants";

/** Pure maths for the Görsel Atölye scenes; drawing lives in components/atelier-scenes.tsx. */

export type Point = { x: number; y: number };

const clean = (v: number) => (v === 0 ? 0 : v);

/** Turkish number text with at most two decimals (1.5 -> "1,5"). */
export function fmt(v: number): string {
  return String(clean(Number(v.toFixed(2)))).replace(".", ",");
}

/** "y = 2x² - 3x + 1" style text; zero terms and coefficients of 1 are left out. */
export function polyText(terms: ReadonlyArray<readonly [number, string]>): string {
  let out = "";
  for (const [coef, unit] of terms) {
    if (coef === 0) continue;
    const abs = Math.abs(coef);
    const body = unit && abs === 1 ? unit : `${fmt(abs)}${unit}`;
    out += out ? ` ${coef < 0 ? "-" : "+"} ${body}` : `${coef < 0 ? "-" : ""}${body}`;
  }
  return `y = ${out || "0"}`;
}

export type Parabola = { isParabola: boolean; vertex: Point | null; disc: number | null; roots: number[]; opensUp: boolean };

export function parabola(a: number, b: number, c: number): Parabola {
  if (a === 0) return { isParabola: false, vertex: null, disc: null, roots: b === 0 ? [] : [clean(-c / b)], opensUp: false };
  const disc = b * b - 4 * a * c;
  const r = clean(-b / (2 * a));
  const vertex = { x: r, y: clean(c - (b * b) / (4 * a)) };
  let roots: number[] = [];
  if (disc === 0) roots = [r];
  else if (disc > 0) {
    const s = Math.sqrt(disc);
    roots = [clean((-b - s) / (2 * a)), clean((-b + s) / (2 * a))].sort((p, q) => p - q);
  }
  return { isParabola: true, vertex, disc, roots, opensUp: a > 0 };
}

export type Segment = {
  same: boolean;
  squared: number;
  distance: number;
  midpoint: Point;
  slope: number | null;
  equation: string;
  xIntercept: number | null;
  yIntercept: number | null;
};

export function segment(a: Point, b: Point): Segment {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const squared = dx * dx + dy * dy;
  const base = { squared, distance: Math.sqrt(squared), midpoint: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  if (dx === 0 && dy === 0) return { ...base, same: true, slope: null, equation: "Noktalar çakışık", xIntercept: null, yIntercept: null };
  if (dx === 0) return { ...base, same: false, slope: null, equation: `x = ${fmt(a.x)}`, xIntercept: a.x, yIntercept: null };
  const m = clean(dy / dx);
  const n = clean(a.y - m * a.x);
  return { ...base, same: false, slope: m, equation: polyText([[m, "x"], [n, ""]]), xIntercept: m === 0 ? null : clean(-n / m), yIntercept: n };
}

/** Angle APB in degrees, measured at p. */
export function angleAt(p: Point, a: Point, b: Point): number {
  const ax = a.x - p.x, ay = a.y - p.y, bx = b.x - p.x, by = b.y - p.y;
  const cos = (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by));
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

/**
 * Points on the unit circle (y up): chord AB sits at the bottom and subtends `central` degrees;
 * P travels along the opposite arc as `t` goes from 0 to 1.
 */
export function circlePoints(central: number, t: number): { a: Point; b: Point; p: Point } {
  const at = (deg: number): Point => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });
  const margin = 12;
  const start = -90 + central / 2 + margin;
  const span = 360 - central - 2 * margin;
  return { a: at(270 - central / 2), b: at(-90 + central / 2), p: at(start + Math.max(0, Math.min(1, t)) * span) };
}

export const SCENE_KEYS = ["parabol", "analitik", "cember"] as const;
export type SceneKey = (typeof SCENE_KEYS)[number];
export function isScene(v: unknown): v is SceneKey {
  return SCENE_KEYS.some((k) => k === v);
}

export type SceneLink = { label: string; exam: Exam; subject: SubjectKey; topic: string };
export type SceneInfo = { key: SceneKey; tab: string; title: string; intro: string; note: string; tries: string[]; links: SceneLink[] };

export const SCENES: SceneInfo[] = [
  {
    key: "parabol",
    tab: "Parabol",
    title: "Fonksiyonlar / Parabol",
    intro: "a, b ve c katsayılarını değiştir; tepe noktası, kökler ve eksen kesişimleri nasıl oynuyor, izle.",
    note: "Kök sayısını tek başına hangi değer belirliyor? Δ'yı izlerken tepe noktasının x eksenine göre konumuna da bak.",
    tries: [
      "a'nın işaretini değiştir: kollar ne yöne açılıyor, tepe noktası en büyük değer mi en küçük değer mi oluyor?",
      "Yalnızca c'yi oynat: grafik nasıl hareket ediyor, y eksenini nerede kesiyor?",
      "Δ = 0 olacak katsayıları bul: tepe noktası nereye oturuyor?",
      "Kökler varken toplamlarını -b/a ile, simetri eksenini köklerin ortasıyla karşılaştır.",
    ],
    links: [
      { label: "AYT Parabol soruları", exam: "AYT", subject: "matematik", topic: "Parabol" },
      { label: "TYT Fonksiyonlar soruları", exam: "TYT", subject: "matematik", topic: "Fonksiyonlar" },
    ],
  },
  {
    key: "analitik",
    tab: "Analitik Geometri",
    title: "Analitik Geometri",
    intro: "A ve B noktalarını taşı; uzaklık, orta nokta, eğim ve doğru denklemi anında güncellensin.",
    note: "Kesikli dik üçgenin kenarları sana hem uzaklığı hem eğimi veriyor. Hangisi hipotenüs, hangisi oran?",
    tries: [
      "A ile B'nin y değerlerini eşitle: eğim ve denklem neye dönüşüyor?",
      "x değerlerini eşitle: eğim neden tanımsız oluyor?",
      "Eğimi 1 ve -1 yapan noktalar bul: doğru eksenlerle kaç derecelik açı yapıyor?",
      "Orta noktanın koordinatlarını A ve B'nin koordinatlarıyla karşılaştır.",
    ],
    links: [
      { label: "TYT Analitik Geometri soruları", exam: "TYT", subject: "geometri", topic: "Analitik Geometri" },
      { label: "AYT Analitik Geometri soruları", exam: "AYT", subject: "geometri", topic: "Analitik Geometri" },
    ],
  },
  {
    key: "cember",
    tab: "Üçgen ve Çember",
    title: "Üçgen ve Çember",
    intro: "AB yayını büyüt, P noktasını çember üzerinde gezdir; merkez açı ile çevre açıyı karşılaştır.",
    note: "P'yi gezdirdiğinde değişen ne, hiç değişmeyen ne? Aynı yayı gören iki açı arasındaki oranı kendin bul.",
    tries: [
      "Merkez açıyı sabit tut, yalnızca P'yi oynat: çevre açı değişiyor mu?",
      "Merkez açıyı 180° yap: AB çap olunca APB üçgeni nasıl bir üçgen oluyor?",
      "Merkez açıyı 120° yap: OAB üçgeninin taban açılarını hesapla.",
    ],
    links: [
      { label: "TYT Çember ve Daire soruları", exam: "TYT", subject: "geometri", topic: "Çember ve Daire" },
      { label: "AYT Çember ve Daire soruları", exam: "AYT", subject: "geometri", topic: "Çember ve Daire" },
      { label: "TYT Üçgenler soruları", exam: "TYT", subject: "geometri", topic: "Üçgenler" },
    ],
  },
];
