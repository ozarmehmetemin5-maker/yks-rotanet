import type { Exam, SubjectKey } from "./constants";

/** Pure maths for the Görsel Atölye scenes; drawing lives in components/atelier-scenes.tsx. */

export type Point = { x: number; y: number };

const clean = (v: number) => (v === 0 ? 0 : v);
const SUP = ["", "", "²", "³", "⁴", "⁵", "⁶"];
export const MAX_DEGREE = 5;

/** Turkish number text with at most two decimals (1.5 -> "1,5"). */
export function fmt(v: number): string {
  return String(clean(Number(v.toFixed(2)))).replace(".", ",");
}

/** Typed number ("2,5" or "-3"); null when it is not a number. */
export function parseNum(text: string): number | null {
  const s = text.trim().replace("−", "-").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

/** Coefficients are indexed by power: [c0, c1, c2, ...]. */
export type Poly = number[];

/**
 * Reads a typed polynomial such as "x^3 - 2x + 1", "y = 0,5x⁴ - x²" or "f(x)=-x^5+3x".
 * Returns null when the text is not a polynomial of degree 5 or less.
 */
export function parsePoly(text: string): Poly | null {
  let s = text.toLowerCase().replace(/\s+/g, "").replace(/−/g, "-").replace(/,/g, ".").replace(/\*/g, "");
  s = s.replace(/^(y|f\(x\))=/, "").replace(/[²³⁴⁵]/g, (ch) => `^${SUP.indexOf(ch)}`);
  if (!s) return null;
  const poly: Poly = Array.from({ length: MAX_DEGREE + 1 }, () => 0);
  const re = /([+-]?)(\d+(?:\.\d+)?)?(x(?:\^(\d+))?)?/y;
  let i = 0;
  while (i < s.length) {
    re.lastIndex = i;
    const m = re.exec(s);
    if (!m || m[0].length === 0) return null;
    const sign = m[1], num = m[2], x = m[3], pow = m[4];
    if ((!num && !x) || (i > 0 && !sign)) return null;
    const deg = x ? (pow ? Number(pow) : 1) : 0;
    if (deg > MAX_DEGREE) return null;
    poly[deg] = (poly[deg] ?? 0) + (sign === "-" ? -1 : 1) * (num ? Number(num) : 1);
    i += m[0].length;
  }
  return poly;
}

export function degree(p: Poly): number {
  for (let d = p.length - 1; d > 0; d--) if (p[d]) return d;
  return 0;
}

export function evalPoly(p: Poly, x: number): number {
  let y = 0;
  for (let d = p.length - 1; d >= 0; d--) y = y * x + (p[d] ?? 0);
  return y;
}

export function derivative(p: Poly): Poly {
  return p.slice(1).map((c, i) => c * (i + 1));
}

/** Antiderivative with constant 0. */
export function antiderivative(p: Poly): Poly {
  return [0, ...p.map((c, i) => c / (i + 1))];
}

/** Signed area between the curve and the x axis from a to b. */
export function integral(p: Poly, a: number, b: number): number {
  const F = antiderivative(p);
  return clean(evalPoly(F, b) - evalPoly(F, a));
}

/** Area counted as positive on both sides of the x axis. */
export function totalArea(p: Poly, a: number, b: number): number {
  const n = 2000;
  const h = (b - a) / n;
  let sum = 0;
  for (let i = 0; i <= n; i++) sum += Math.abs(evalPoly(p, a + i * h)) * (i === 0 || i === n ? 0.5 : 1);
  return Math.abs(sum * h);
}

/** "2x³ - x + 1" style text; zero terms and coefficients of 1 are left out. */
export function polyBody(p: Poly): string {
  let out = "";
  for (let d = p.length - 1; d >= 0; d--) {
    const coef = p[d] ?? 0;
    if (coef === 0) continue;
    const unit = d === 0 ? "" : `x${SUP[d] ?? `^${d}`}`;
    const abs = Math.abs(coef);
    const body = unit && abs === 1 ? unit : `${fmt(abs)}${unit}`;
    out += out ? ` ${coef < 0 ? "-" : "+"} ${body}` : `${coef < 0 ? "-" : ""}${body}`;
  }
  return out || "0";
}

function signChanges(f: (x: number) => number, min: number, max: number): number[] {
  const found: number[] = [];
  const steps = Math.round((max - min) * 20);
  let px = min, py = f(min);
  for (let i = 1; i <= steps; i++) {
    const x = min + i / 20, y = f(x);
    if (Math.abs(py) < 1e-9) found.push(px);
    else if (py * y < 0) {
      let lo = px, hi = x, flo = py;
      for (let k = 0; k < 60; k++) {
        const mid = (lo + hi) / 2, fm = f(mid);
        if (flo * fm <= 0) hi = mid;
        else { lo = mid; flo = fm; }
      }
      found.push((lo + hi) / 2);
    }
    px = x; py = y;
  }
  if (Math.abs(py) < 1e-9) found.push(px);
  return found;
}

/** Real roots between min and max, including roots where the curve only touches the axis. */
export function rootsIn(p: Poly, min = -8, max = 8): number[] {
  if (degree(p) === 0) return [];
  const all = [...signChanges((x) => evalPoly(p, x), min, max), ...extremaIn(p, min, max).filter((e) => Math.abs(e.y) < 1e-7).map((e) => e.x)];
  const out: number[] = [];
  for (const r of all.sort((a, b) => a - b)) {
    const v = clean(Number(r.toFixed(6)));
    if (!out.some((o) => Math.abs(o - v) < 1e-4)) out.push(v);
  }
  return out;
}

/** Local maximum and minimum points between min and max. */
export function extremaIn(p: Poly, min = -8, max = 8): Point[] {
  if (degree(p) < 2) return [];
  const d = derivative(p);
  return signChanges((x) => evalPoly(d, x), min, max).map((x) => ({ x: clean(Number(x.toFixed(6))), y: clean(Number(evalPoly(p, x).toFixed(6))) }));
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
  return { ...base, same: false, slope: m, equation: `y = ${polyBody([n, m])}`, xIntercept: m === 0 ? null : clean(-n / m), yIntercept: n };
}

export const SCENE_KEYS = ["fonksiyon", "turev", "integral", "analitik"] as const;
export type SceneKey = (typeof SCENE_KEYS)[number];
export function isScene(v: unknown): v is SceneKey {
  return SCENE_KEYS.some((k) => k === v);
}

export type SceneLink = { label: string; exam: Exam; subject: SubjectKey; topic: string };
export type SceneInfo = { key: SceneKey; tab: string; title: string; intro: string; note: string; tries: string[]; links: SceneLink[] };

export const SCENES: SceneInfo[] = [
  {
    key: "fonksiyon",
    tab: "Fonksiyon Grafiği",
    title: "Fonksiyon Grafiği",
    intro: "Denklemini kendin yaz: 1. dereceden 5. dereceye kadar her polinomun grafiğini, köklerini ve uç noktalarını gör.",
    note: "Derece ile grafiğin x eksenini en fazla kaç kez kesebildiği arasında nasıl bir bağ var? Kendi denklemlerinle dene.",
    tries: [
      "x² - 4, x³ - 4x ve x⁴ - 5x² + 4 yaz: kök sayısı dereceyle nasıl değişiyor?",
      "Baş katsayının işaretini değiştir: grafiğin iki ucu nereye gidiyor? Tek ve çift derecede fark var mı?",
      "x³ - 3x² + 4 yaz: grafik x eksenine nerede teğet? O kök denklemde kaç kez geçiyor?",
      "Sabit terimi değiştir: grafik nasıl kayıyor, y eksenini nerede kesiyor?",
    ],
    links: [
      { label: "AYT Polinomlar soruları", exam: "AYT", subject: "matematik", topic: "Polinomlar" },
      { label: "AYT Parabol soruları", exam: "AYT", subject: "matematik", topic: "Parabol" },
      { label: "TYT Fonksiyonlar soruları", exam: "TYT", subject: "matematik", topic: "Fonksiyonlar" },
    ],
  },
  {
    key: "turev",
    tab: "Türev",
    title: "Türev ve Teğet",
    intro: "Fonksiyonunu yaz; türevini ve seçtiğin noktadaki teğeti gör.",
    note: "Teğetin eğimi sıfır olduğunda grafik nasıl bir noktada? Türevin işareti grafiğin artıp azalması hakkında ne söylüyor?",
    tries: [
      "x₀ değerini değiştir: teğetin eğimi ne zaman pozitif, ne zaman negatif, ne zaman sıfır?",
      "x³ - 3x yaz, x₀ için 1 ve -1 dene: teğet neden yatay?",
      "Türevin köklerini fonksiyonun tepe ve çukur noktalarıyla karşılaştır.",
      "Fonksiyona sabit bir sayı ekle: türev değişiyor mu?",
    ],
    links: [{ label: "AYT Türev soruları", exam: "AYT", subject: "matematik", topic: "Türev" }],
  },
  {
    key: "integral",
    tab: "İntegral",
    title: "İntegral ve Alan",
    intro: "Fonksiyonunu ve sınırları yaz; grafikle x ekseni arasındaki alanı renkli olarak gör.",
    note: "x ekseninin altında kalan alan integrale hangi işaretle katılıyor? İntegral ile toplam alan ne zaman eşit olur?",
    tries: [
      "x³ - 4x için sınırları -2 ile 2 yap: integral neden 0 çıkıyor, toplam alan neden çıkmıyor?",
      "Sınırların yerini değiştir (a ile b): integralin işaretine ne oluyor?",
      "x² yaz, sınırları 0 ile 3 yap: sonucu ilkel fonksiyonla kendin hesaplayıp karşılaştır.",
      "İlkel fonksiyonun türevini al: hangi fonksiyona dönüyorsun?",
    ],
    links: [{ label: "AYT Matematik soruları", exam: "AYT", subject: "matematik", topic: "İntegral" }],
  },
  {
    key: "analitik",
    tab: "Analitik Geometri",
    title: "Analitik Geometri",
    intro: "A ve B noktalarının koordinatlarını ve istersen kendi doğru denklemini yaz; uzaklık, orta nokta, eğim, doğru denklemi ve kesişim hesaplansın.",
    note: "Kesikli dik üçgenin kenarları sana hem uzaklığı hem eğimi veriyor. Hangisi hipotenüs, hangisi oran?",
    tries: [
      "A ile B'nin y değerlerini eşitle: eğim ve denklem neye dönüşüyor?",
      "x değerlerini eşitle: eğim neden tanımsız oluyor?",
      "Eğimi 1 ve -1 yapan noktalar bul: doğru eksenlerle kaç derecelik açı yapıyor?",
      "Orta noktanın koordinatlarını A ve B'nin koordinatlarıyla karşılaştır.",
      "Kendi doğrunu AB ile aynı eğimde yaz: neden kesişmiyorlar? Eğimlerin çarpımı -1 olunca ne oluyor?",
    ],
    links: [
      { label: "TYT Analitik Geometri soruları", exam: "TYT", subject: "geometri", topic: "Analitik Geometri" },
      { label: "AYT Analitik Geometri soruları", exam: "AYT", subject: "geometri", topic: "Analitik Geometri" },
    ],
  },
];
