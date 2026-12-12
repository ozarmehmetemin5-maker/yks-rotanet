import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { degree, derivative, antiderivative, evalPoly, extremaIn, fmt, integral, parseNum, parsePoly, polyBody, rootsIn, segment, totalArea, type Poly } from "@/lib/atelier";
import { Input } from "@/components/ui/input";

const SIZE = 320;
const MID = SIZE / 2;
const UNIT = 20;
const sx = (x: number) => MID + x * UNIT;
const sy = (y: number) => MID - y * UNIT;
const pt = (x: number, y: number) => `(${fmt(x)}, ${fmt(y)})`;
const labelClass = "fill-foreground text-[11px] font-semibold";
const clampY = (y: number) => Math.max(-40, Math.min(40, y));

function Board({ label, children }: { label: string; children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={label} className="mx-auto block aspect-square w-full max-w-[30rem] rounded-2xl border border-border bg-background">
      {children}
    </svg>
  );
}

function Grid() {
  const ticks = Array.from({ length: 17 }, (_, i) => i - 8);
  return (
    <g>
      {ticks.map((t) => (
        <g key={t} className="stroke-border" strokeWidth={t === 0 ? 0 : 0.6}>
          <line x1={sx(t)} y1={0} x2={sx(t)} y2={SIZE} />
          <line x1={0} y1={sy(t)} x2={SIZE} y2={sy(t)} />
        </g>
      ))}
      <g className="stroke-muted-foreground" strokeWidth={1.2}>
        <line x1={0} y1={MID} x2={SIZE} y2={MID} />
        <line x1={MID} y1={0} x2={MID} y2={SIZE} />
      </g>
      <g className="fill-muted-foreground text-[9px]">
        {ticks.filter((t) => t !== 0 && t % 2 === 0 && Math.abs(t) < 8).map((t) => (
          <g key={t}>
            <text x={sx(t)} y={MID + 11} textAnchor="middle">{t}</text>
            <text x={MID - 4} y={sy(t) + 3} textAnchor="end">{t}</text>
          </g>
        ))}
        <text x={SIZE - 6} y={MID - 5} textAnchor="end">x</text>
        <text x={MID + 6} y={10}>y</text>
      </g>
    </g>
  );
}

/** Curve of p between x = from and x = to; `shape` keeps only the part above (1) or below (-1) the x axis and closes it. */
function curvePath(p: Poly, from = -8, to = 8, shape: 0 | 1 | -1 = 0): string {
  const n = Math.max(2, Math.round(Math.abs(to - from) * 12));
  let d = shape ? `M${sx(from).toFixed(1)} ${MID}` : "";
  for (let i = 0; i <= n; i++) {
    const x = from + ((to - from) * i) / n;
    const y = evalPoly(p, x);
    const shown = shape === 1 ? Math.max(0, y) : shape === -1 ? Math.min(0, y) : y;
    d += `${d ? "L" : "M"}${sx(x).toFixed(1)} ${sy(clampY(shown)).toFixed(1)}`;
  }
  return shape ? `${d}L${sx(to).toFixed(1)} ${MID}Z` : d;
}

const SUPERSCRIPTS = "⁰¹²³⁴⁵";
const EQUATION_KEYS = { poly: ["x", "x²", "x³", "x⁴", "x⁵", "+", "−", ","], line: ["x", "+", "−", ","] };
const KEY_CLASS = "h-10 min-w-10 rounded-lg border border-border bg-secondary/60 px-2 text-base font-semibold transition-colors hover:bg-secondary active:bg-primary/15";

/** `keys` shows the equation keypad (powers typed in one tap); number fields get a ± key because phone number pads have no minus. */
function Field({ label, value, onChange, error, placeholder, wide, keys }: { label: string; value: string; onChange: (v: string) => void; error?: string | undefined; placeholder?: string; wide?: boolean; keys?: keyof typeof EQUATION_KEYS }) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caret.current === null) return;
    ref.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [value]);
  const edit = (next: string, pos: number) => {
    caret.current = pos;
    onChange(next);
    ref.current?.focus();
  };
  const range = (): [number, number] => {
    const start = ref.current?.selectionStart ?? value.length;
    return [start, ref.current?.selectionEnd ?? start];
  };
  const insert = (text: string) => {
    const [start, end] = range();
    edit(value.slice(0, start) + text + value.slice(end), start + text.length);
  };
  const erase = () => {
    const [start, end] = range();
    const from = start === end ? Math.max(0, start - 1) : start;
    edit(value.slice(0, from) + value.slice(end), from);
  };
  const flipSign = () => {
    const next = value.trim().startsWith("-") ? value.trim().slice(1) : `-${value.trim()}`;
    edit(next, next.length);
  };
  const typed = (el: HTMLInputElement) => {
    if (!keys) return onChange(el.value);
    // "x^3" becomes "x³" while typing, as in GeoGebra.
    const pretty = el.value.replace(/\^([2-5])/g, (_, d: string) => SUPERSCRIPTS[Number(d)] ?? "");
    if (pretty !== el.value) caret.current = (el.selectionStart ?? el.value.length) - (el.value.length - pretty.length);
    onChange(pretty);
  };
  const key = (text: string, name: string, run: () => void) => (
    <button key={name} type="button" aria-label={name} className={KEY_CLASS} onPointerDown={(e) => e.preventDefault()} onClick={run}>{text}</button>
  );
  return (
    <div className={`min-w-0 space-y-1 ${wide ? "col-span-full" : ""}`}>
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      <div className="flex min-w-0 gap-1.5">
        <Input ref={ref} id={id} value={value} onChange={(e) => typed(e.target)} placeholder={placeholder} inputMode={keys ? "text" : "decimal"} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-invalid={error ? true : undefined} className={`min-w-0 text-base ${keys ? "h-11 text-lg" : "h-10"}`} />
        {keys ? null : key("±", "İşaret değiştir", flipSign)}
      </div>
      {keys ? (
        <div className="flex flex-wrap gap-1.5 pt-1" role="group" aria-label="Denklem tuşları">
          {EQUATION_KEYS[keys].map((k) => key(k, k, () => insert(k)))}
          {key("⌫", "Sil", erase)}
          {key("Temizle", "Temizle", () => edit("", 0))}
        </div>
      ) : null}
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

function Stat({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl bg-secondary/60 px-3 py-2">
      <dt className="text-xs text-muted-foreground">{name}</dt>
      <dd className="break-words text-sm font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

function Layout({ board, fields, stats }: { board: ReactNode; fields: ReactNode; stats: ReactNode }) {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div className="min-w-0">{board}</div>
      <div className="min-w-0 space-y-4">
        <div className="grid grid-cols-2 gap-3">{fields}</div>
        <dl className="grid grid-cols-2 gap-2">{stats}</dl>
      </div>
    </div>
  );
}

const POLY_ERROR = "En fazla 5. dereceden bir polinom yaz. Örnek: x³ - 2x + 1";
const NUM_ERROR = "Bir sayı yaz";
const LINE_ERROR = "Bir doğru denklemi yaz. Örnek: x + 3 veya -2x + 1";
const list = (items: string[], empty: string) => (items.length ? items.join(", ") : empty);

export function FunctionScene() {
  const [text, setText] = useState("x³ - 3x² + 4");
  const p = parsePoly(text);
  const roots = p ? rootsIn(p) : [];
  const extrema = p ? extremaIn(p) : [];
  return (
    <Layout
      board={
        <Board label={p ? `y = ${polyBody(p)} grafiği` : "Grafik"}>
          <Grid />
          {p ? (
            <>
              <path d={curvePath(p)} fill="none" className="stroke-primary" strokeWidth={2.5} strokeLinejoin="round" />
              <circle cx={MID} cy={sy(clampY(evalPoly(p, 0)))} r={4} className="fill-foreground" />
              {roots.map((r) => <circle key={r} cx={sx(r)} cy={MID} r={4} className="fill-primary" />)}
              {extrema.map((e) => <circle key={e.x} cx={sx(e.x)} cy={sy(clampY(e.y))} r={4.5} className="fill-like" />)}
            </>
          ) : null}
        </Board>
      }
      fields={<Field wide keys="poly" label="Denklem: y =" value={text} onChange={setText} error={p ? undefined : POLY_ERROR} placeholder="x³ - 2x + 1" />}
      stats={
        p ? (
          <>
            <Stat name="Denklem">y = {polyBody(p)}</Stat>
            <Stat name="Derece">{degree(p)}</Stat>
            <Stat name="Kökler (-8 ile 8 arası)">{list(roots.map((r) => `x = ${fmt(r)}`), "Gerçek kök yok")}</Stat>
            <Stat name="Kök sayısı">{roots.length}</Stat>
            <Stat name="Tepe ve çukur noktaları">{list(extrema.map((e) => pt(e.x, e.y)), "Yok")}</Stat>
            <Stat name="y eksenini kestiği nokta">{pt(0, evalPoly(p, 0))}</Stat>
          </>
        ) : null
      }
    />
  );
}

/** One scene per idea: "turev" draws the tangent, "integral" colours the area. */
export function CalculusScene({ mode }: { mode: "turev" | "integral" }) {
  const tangent = mode === "turev";
  const [text, setText] = useState("x³ - 4x");
  const [x0Text, setX0] = useState("1");
  const [aText, setA] = useState("-2");
  const [bText, setB] = useState("2");
  const p = parsePoly(text);
  const x0 = parseNum(x0Text), a = parseNum(aText), b = parseNum(bText);
  const d = p ? derivative(p) : null;
  const slope = d && x0 !== null ? evalPoly(d, x0) : null;
  const y0 = p && x0 !== null ? evalPoly(p, x0) : null;
  const hasArea = !tangent && p !== null && a !== null && b !== null;
  return (
    <Layout
      board={
        <Board label={p ? `f(x) = ${polyBody(p)} grafiği ve ${tangent ? "teğeti" : "boyalı alanı"}` : "Grafik"}>
          <Grid />
          {p ? (
            <>
              {hasArea ? (
                <>
                  <path d={curvePath(p, a, b, 1)} className="fill-primary/30" />
                  <path d={curvePath(p, a, b, -1)} className="fill-like/30" />
                  <line x1={sx(a)} y1={MID} x2={sx(a)} y2={sy(clampY(evalPoly(p, a)))} className="stroke-muted-foreground" strokeDasharray="3 3" />
                  <line x1={sx(b)} y1={MID} x2={sx(b)} y2={sy(clampY(evalPoly(p, b)))} className="stroke-muted-foreground" strokeDasharray="3 3" />
                </>
              ) : null}
              <path d={curvePath(p)} fill="none" className="stroke-primary" strokeWidth={2.5} strokeLinejoin="round" />
              {tangent && x0 !== null && slope !== null && y0 !== null ? (
                <>
                  <line x1={sx(x0 - 20)} y1={sy(y0 - 20 * slope)} x2={sx(x0 + 20)} y2={sy(y0 + 20 * slope)} className="stroke-like" strokeWidth={1.5} />
                  <circle cx={sx(x0)} cy={sy(clampY(y0))} r={4.5} className="fill-like" />
                </>
              ) : null}
            </>
          ) : null}
        </Board>
      }
      fields={
        <>
          <Field wide keys="poly" label="Fonksiyon: f(x) =" value={text} onChange={setText} error={p ? undefined : POLY_ERROR} placeholder="x³ - 4x" />
          {tangent ? (
            <Field wide label="Teğet noktası x₀" value={x0Text} onChange={setX0} error={x0 === null ? NUM_ERROR : undefined} />
          ) : (
            <>
              <Field label="Alt sınır a" value={aText} onChange={setA} error={a === null ? NUM_ERROR : undefined} />
              <Field label="Üst sınır b" value={bText} onChange={setB} error={b === null ? NUM_ERROR : undefined} />
            </>
          )}
        </>
      }
      stats={
        !p || !d ? null : tangent ? (
          <>
            <Stat name="Türev">f′(x) = {polyBody(d)}</Stat>
            <Stat name="Teğetin eğimi">{x0 !== null && slope !== null ? `f′(${fmt(x0)}) = ${fmt(slope)}` : "–"}</Stat>
            <Stat name="Değme noktası">{x0 !== null && y0 !== null ? pt(x0, y0) : "–"}</Stat>
          </>
        ) : (
          <>
            <Stat name="İlkel fonksiyon">F(x) = {polyBody(antiderivative(p))} + c</Stat>
            <Stat name="İntegral (a'dan b'ye)">{hasArea ? fmt(integral(p, a, b)) : "–"}</Stat>
            <Stat name="Toplam boyalı alan">{hasArea ? `${fmt(totalArea(p, a, b))} br²` : "–"}</Stat>
          </>
        )
      }
    />
  );
}

export function LineScene() {
  const [t, setT] = useState({ x1: "-4", y1: "-1", x2: "4", y2: "3" });
  const x1 = parseNum(t.x1), y1 = parseNum(t.y1), x2 = parseNum(t.x2), y2 = parseNum(t.y2);
  const ok = x1 !== null && y1 !== null && x2 !== null && y2 !== null;
  const s = ok ? segment({ x: x1, y: y1 }, { x: x2, y: y2 }) : null;
  const m = s?.slope ?? null;
  const line = !ok || !s || s.same ? null : m === null ? { ax: x1, ay: -9, bx: x1, by: 9 } : { ax: -9, ay: y1 + m * (-9 - x1), bx: 9, by: y1 + m * (9 - x1) };
  const [eq, setEq] = useState("x + 3");
  const typed = parsePoly(eq);
  // The student's own line y = kx + c; an empty box simply hides it.
  const own = typed && degree(typed) <= 1 ? { k: typed[1] ?? 0, c: typed[0] ?? 0 } : null;
  const eqError = eq.trim() && !own ? LINE_ERROR : undefined;
  const meet = !own || !ok || !s || s.same ? null : m === null ? { x: x1, y: own.k * x1 + own.c } : m === own.k ? null : { x: (own.c - (y1 - m * x1)) / (m - own.k), y: 0 };
  if (meet && m !== null) meet.y = own ? own.k * meet.x + own.c : 0;
  const relation = !own || !ok || !s || s.same ? "–" : meet ? `${m !== null && Math.abs(m * own.k + 1) < 1e-9 ? "Dik kesişir" : "Kesişir"}: P${pt(meet.x, meet.y)}` : Math.abs(own.c - (y1 - (m ?? 0) * x1)) < 1e-9 ? "Çakışık (aynı doğru)" : "Paralel (kesişmez)";
  const field = (key: keyof typeof t, label: string, v: number | null) => <Field label={label} value={t[key]} onChange={(val) => setT((prev) => ({ ...prev, [key]: val }))} error={v === null ? NUM_ERROR : undefined} />;
  return (
    <Layout
      board={
        <Board label={ok ? `A${pt(x1, y1)} ve B${pt(x2, y2)} noktalarından geçen doğru` : "Koordinat düzlemi"}>
          <Grid />
          {ok && s ? (
            <>
              {line ? <line x1={sx(line.ax)} y1={sy(line.ay)} x2={sx(line.bx)} y2={sy(line.by)} className="stroke-primary/40" strokeWidth={1.5} /> : null}
              <path d={`M${sx(x1)} ${sy(y1)}H${sx(x2)}V${sy(y2)}`} fill="none" className="stroke-like" strokeWidth={1.2} strokeDasharray="4 4" />
              <line x1={sx(x1)} y1={sy(y1)} x2={sx(x2)} y2={sy(y2)} className="stroke-primary" strokeWidth={3} strokeLinecap="round" />
              <circle cx={sx(s.midpoint.x)} cy={sy(s.midpoint.y)} r={4} className="fill-like" />
              <circle cx={sx(x1)} cy={sy(y1)} r={5} className="fill-primary" />
              <circle cx={sx(x2)} cy={sy(y2)} r={5} className="fill-primary" />
              <text x={sx(x1) + 8} y={sy(y1) - 8} className={labelClass}>A</text>
              <text x={sx(x2) + 8} y={sy(y2) - 8} className={labelClass}>B</text>
              {s.same ? null : <text x={sx(s.midpoint.x) + 8} y={sy(s.midpoint.y) + 14} className={labelClass}>M</text>}
            </>
          ) : null}
          {own ? <line x1={sx(-9)} y1={sy(own.c - 9 * own.k)} x2={sx(9)} y2={sy(own.c + 9 * own.k)} className="stroke-like" strokeWidth={2} /> : null}
          {meet && Math.abs(meet.x) <= 8 && Math.abs(meet.y) <= 8 ? (
            <>
              <circle cx={sx(meet.x)} cy={sy(meet.y)} r={4.5} className="fill-foreground" />
              <text x={sx(meet.x) + 8} y={sy(meet.y) - 8} className={labelClass}>P</text>
            </>
          ) : null}
        </Board>
      }
      fields={
        <>
          {field("x1", "A noktası x", x1)}
          {field("y1", "A noktası y", y1)}
          {field("x2", "B noktası x", x2)}
          {field("y2", "B noktası y", y2)}
          <Field wide keys="line" label="Kendi doğrun: y =" value={eq} onChange={setEq} error={eqError} placeholder="x + 3" />
        </>
      }
      stats={
        ok && s ? (
          <>
            <Stat name="Noktalar">A{pt(x1, y1)}, B{pt(x2, y2)}</Stat>
            <Stat name="Uzaklık |AB|">{Number.isInteger(s.distance) ? fmt(s.distance) : `√${fmt(s.squared)} ≈ ${fmt(s.distance)}`}</Stat>
            <Stat name="Orta nokta">M{pt(s.midpoint.x, s.midpoint.y)}</Stat>
            <Stat name="Eğim">{s.same ? "–" : m === null ? "Tanımsız (dikey doğru)" : `m = ${fmt(y2 - y1)}/${fmt(x2 - x1)} = ${fmt(m)}`}</Stat>
            <Stat name="Doğru denklemi">{s.equation}</Stat>
            <Stat name="Eksenleri kestiği noktalar">
              {s.same ? "–" : [s.xIntercept === null ? null : `x: ${pt(s.xIntercept, 0)}`, s.yIntercept === null ? null : `y: ${pt(0, s.yIntercept)}`].filter(Boolean).join(" · ") || "–"}
            </Stat>
            <Stat name="Kendi doğrun">{own && typed ? `y = ${polyBody(typed)} (eğim ${fmt(own.k)})` : "–"}</Stat>
            <Stat name="AB doğrusuyla ilişkisi">{relation}</Stat>
          </>
        ) : null
      }
    />
  );
}
