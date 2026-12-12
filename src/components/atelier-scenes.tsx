import { useState, type ReactNode } from "react";
import { angleAt, circlePoints, fmt, parabola, polyText, segment, type Point } from "@/lib/atelier";

const SIZE = 320;
const MID = SIZE / 2;
const UNIT = 20;
const sx = (x: number) => MID + x * UNIT;
const sy = (y: number) => MID - y * UNIT;
const pt = (x: number, y: number) => `(${fmt(x)}, ${fmt(y)})`;
const labelClass = "fill-foreground text-[11px] font-semibold";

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

function Slider({ label, value, min, max, step = 1, unit = "", onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-sm">
        <span className="min-w-0 truncate">{label}</span>
        <span className="font-semibold tabular-nums">{fmt(value)}{unit}</span>
      </span>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-8 w-full accent-primary" />
    </label>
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

function Layout({ board, sliders, stats }: { board: ReactNode; sliders: ReactNode; stats: ReactNode }) {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div className="min-w-0">{board}</div>
      <div className="min-w-0 space-y-4">
        <div className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-1">{sliders}</div>
        <dl className="grid grid-cols-2 gap-2">{stats}</dl>
      </div>
    </div>
  );
}

export function ParabolaScene() {
  const [a, setA] = useState(1);
  const [b, setB] = useState(-2);
  const [c, setC] = useState(-3);
  const p = parabola(a, b, c);
  const f = (x: number) => a * x * x + b * x + c;
  let path = "";
  for (let i = 0; i <= 160; i++) {
    const x = -8 + i * 0.1;
    path += `${i ? "L" : "M"}${sx(x).toFixed(1)} ${sy(Math.max(-40, Math.min(40, f(x)))).toFixed(1)}`;
  }
  const equation = polyText([[a, "x²"], [b, "x"], [c, ""]]);
  return (
    <Layout
      board={
        <Board label={`${equation} grafiği`}>
          <Grid />
          {p.vertex ? <line x1={sx(p.vertex.x)} y1={0} x2={sx(p.vertex.x)} y2={SIZE} className="stroke-like" strokeWidth={1} strokeDasharray="4 4" /> : null}
          <path d={path} fill="none" className="stroke-primary" strokeWidth={2.5} strokeLinejoin="round" />
          {p.roots.map((r) => <circle key={r} cx={sx(r)} cy={MID} r={4} className="fill-primary" />)}
          <circle cx={MID} cy={sy(c)} r={4} className="fill-foreground" />
          {p.vertex ? (
            <>
              <circle cx={sx(p.vertex.x)} cy={sy(p.vertex.y)} r={4.5} className="fill-like" />
              <text x={sx(p.vertex.x) + 7} y={sy(p.vertex.y) + (p.opensUp ? 14 : -7)} className={labelClass}>T</text>
            </>
          ) : null}
        </Board>
      }
      sliders={
        <>
          <Slider label="a katsayısı" value={a} min={-3} max={3} step={0.5} onChange={setA} />
          <Slider label="b katsayısı" value={b} min={-6} max={6} onChange={setB} />
          <Slider label="c katsayısı" value={c} min={-6} max={6} onChange={setC} />
        </>
      }
      stats={
        <>
          <Stat name="Denklem">{equation}</Stat>
          <Stat name="Kollar">{!p.isParabola ? "Parabol değil (a = 0)" : p.opensUp ? "Yukarı" : "Aşağı"}</Stat>
          <Stat name="Tepe noktası">{p.vertex ? `T${pt(p.vertex.x, p.vertex.y)}` : "Yok"}</Stat>
          <Stat name="Simetri ekseni">{p.vertex ? `x = ${fmt(p.vertex.x)}` : "Yok"}</Stat>
          <Stat name="Diskriminant">{p.disc === null ? "–" : `Δ = ${fmt(p.disc)}`}</Stat>
          <Stat name="Kökler">{p.roots.length ? p.roots.map((r) => `x = ${fmt(r)}`).join(", ") : "Gerçek kök yok"}</Stat>
          <Stat name="y eksenini kestiği nokta">{pt(0, c)}</Stat>
          <Stat name="Kök sayısı">{p.roots.length}</Stat>
        </>
      }
    />
  );
}

export function LineScene() {
  const [x1, setX1] = useState(-4);
  const [y1, setY1] = useState(-1);
  const [x2, setX2] = useState(4);
  const [y2, setY2] = useState(3);
  const s = segment({ x: x1, y: y1 }, { x: x2, y: y2 });
  const m = s.slope;
  const line = s.same ? null : m === null ? { ax: x1, ay: -9, bx: x1, by: 9 } : { ax: -9, ay: y1 + m * (-9 - x1), bx: 9, by: y1 + m * (9 - x1) };
  return (
    <Layout
      board={
        <Board label={`A${pt(x1, y1)} ve B${pt(x2, y2)} noktalarından geçen doğru`}>
          <Grid />
          {line ? <line x1={sx(line.ax)} y1={sy(line.ay)} x2={sx(line.bx)} y2={sy(line.by)} className="stroke-primary/40" strokeWidth={1.5} /> : null}
          <path d={`M${sx(x1)} ${sy(y1)}H${sx(x2)}V${sy(y2)}`} fill="none" className="stroke-like" strokeWidth={1.2} strokeDasharray="4 4" />
          <line x1={sx(x1)} y1={sy(y1)} x2={sx(x2)} y2={sy(y2)} className="stroke-primary" strokeWidth={3} strokeLinecap="round" />
          <circle cx={sx(s.midpoint.x)} cy={sy(s.midpoint.y)} r={4} className="fill-like" />
          <circle cx={sx(x1)} cy={sy(y1)} r={5} className="fill-primary" />
          <circle cx={sx(x2)} cy={sy(y2)} r={5} className="fill-primary" />
          <text x={sx(x1) + 8} y={sy(y1) - 8} className={labelClass}>A</text>
          <text x={sx(x2) + 8} y={sy(y2) - 8} className={labelClass}>B</text>
          {s.same ? null : <text x={sx(s.midpoint.x) + 8} y={sy(s.midpoint.y) + 14} className={labelClass}>M</text>}
        </Board>
      }
      sliders={
        <>
          <Slider label="A noktası x" value={x1} min={-6} max={6} onChange={setX1} />
          <Slider label="A noktası y" value={y1} min={-6} max={6} onChange={setY1} />
          <Slider label="B noktası x" value={x2} min={-6} max={6} onChange={setX2} />
          <Slider label="B noktası y" value={y2} min={-6} max={6} onChange={setY2} />
        </>
      }
      stats={
        <>
          <Stat name="Noktalar">A{pt(x1, y1)}, B{pt(x2, y2)}</Stat>
          <Stat name="Uzaklık |AB|">{Number.isInteger(s.distance) ? fmt(s.distance) : `√${s.squared} ≈ ${fmt(s.distance)}`}</Stat>
          <Stat name="Orta nokta">M{pt(s.midpoint.x, s.midpoint.y)}</Stat>
          <Stat name="Eğim">{s.same ? "–" : m === null ? "Tanımsız (dikey doğru)" : `m = ${fmt(y2 - y1)}/${fmt(x2 - x1)} = ${fmt(m)}`}</Stat>
          <Stat name="Doğru denklemi">{s.equation}</Stat>
          <Stat name="Eksenleri kestiği noktalar">
            {s.same ? "–" : [s.xIntercept === null ? null : `x: ${pt(s.xIntercept, 0)}`, s.yIntercept === null ? null : `y: ${pt(0, s.yIntercept)}`].filter(Boolean).join(" · ") || "–"}
          </Stat>
        </>
      }
    />
  );
}

const RADIUS = 112;
const onCircle = (p: Point, scale = RADIUS): Point => ({ x: MID + p.x * scale, y: MID - p.y * scale });

/** Small arc marking the angle at `c` between the rays towards p1 and p2 (screen coordinates). */
function angleArc(c: Point, p1: Point, p2: Point, r: number, sweep?: 0 | 1): string {
  const unit = (p: Point) => {
    const d = Math.hypot(p.x - c.x, p.y - c.y) || 1;
    return { x: (p.x - c.x) / d, y: (p.y - c.y) / d };
  };
  const u1 = unit(p1), u2 = unit(p2);
  const flag = sweep ?? (u1.x * u2.y - u1.y * u2.x > 0 ? 1 : 0);
  return `M${(c.x + u1.x * r).toFixed(1)} ${(c.y + u1.y * r).toFixed(1)}A${r} ${r} 0 0 ${flag} ${(c.x + u2.x * r).toFixed(1)} ${(c.y + u2.y * r).toFixed(1)}`;
}

export function CircleScene() {
  const [central, setCentral] = useState(100);
  const [pos, setPos] = useState(50);
  const pts = circlePoints(central, pos / 100);
  const inscribed = angleAt(pts.p, pts.a, pts.b);
  const o = { x: MID, y: MID };
  const a = onCircle(pts.a), b = onCircle(pts.b), p = onCircle(pts.p);
  const la = onCircle(pts.a, RADIUS + 14), lb = onCircle(pts.b, RADIUS + 14), lp = onCircle(pts.p, RADIUS + 14);
  const bis = (() => {
    const da = Math.hypot(a.x - p.x, a.y - p.y) || 1, db = Math.hypot(b.x - p.x, b.y - p.y) || 1;
    const x = (a.x - p.x) / da + (b.x - p.x) / db, y = (a.y - p.y) / da + (b.y - p.y) / db;
    const d = Math.hypot(x, y) || 1;
    return { x: p.x + (x / d) * 36, y: p.y + (y / d) * 36 };
  })();
  const isDiameter = central === 180;
  return (
    <Layout
      board={
        <Board label={`Merkez açı ${fmt(central)} derece, çevre açı ${fmt(inscribed)} derece`}>
          <circle cx={MID} cy={MID} r={RADIUS} fill="none" className="stroke-muted-foreground" strokeWidth={1.5} />
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="stroke-border" strokeWidth={1.5} strokeDasharray="4 4" />
          <path d={`M${a.x} ${a.y}L${o.x} ${o.y}L${b.x} ${b.y}`} fill="none" className="stroke-primary" strokeWidth={2.5} strokeLinejoin="round" />
          <path d={`M${a.x} ${a.y}L${p.x} ${p.y}L${b.x} ${b.y}`} fill="none" className="stroke-like" strokeWidth={2.5} strokeLinejoin="round" />
          <path d={angleArc(o, a, b, 20, 0)} fill="none" className="stroke-primary" strokeWidth={1.5} />
          <path d={angleArc(p, a, b, 20)} fill="none" className="stroke-like" strokeWidth={1.5} />
          <text x={MID} y={MID + 38} textAnchor="middle" className="fill-primary text-[11px] font-bold">{fmt(central)}°</text>
          <text x={bis.x} y={bis.y + 4} textAnchor="middle" className="fill-like text-[11px] font-bold">{fmt(inscribed)}°</text>
          {[a, b, p, o].map((q, i) => <circle key={i} cx={q.x} cy={q.y} r={4} className={i === 2 ? "fill-like" : "fill-primary"} />)}
          <text x={la.x} y={la.y + 4} textAnchor="middle" className={labelClass}>A</text>
          <text x={lb.x} y={lb.y + 4} textAnchor="middle" className={labelClass}>B</text>
          <text x={lp.x} y={lp.y + 4} textAnchor="middle" className={labelClass}>P</text>
          <text x={MID + 8} y={MID - 6} className={labelClass}>O</text>
        </Board>
      }
      sliders={
        <>
          <Slider label="Merkez açı (AOB)" value={central} min={20} max={180} step={10} unit="°" onChange={setCentral} />
          <Slider label="P noktasının konumu" value={pos} min={0} max={100} unit="%" onChange={setPos} />
        </>
      }
      stats={
        <>
          <Stat name="Merkez açı (AOB)">{fmt(central)}°</Stat>
          <Stat name="Çevre açı (APB)">{fmt(inscribed)}°</Stat>
          <Stat name="AB yayı">{fmt(central)}°</Stat>
          <Stat name="Merkez açı / çevre açı">{fmt(central / inscribed)}</Stat>
          <Stat name="OAB taban açıları">{fmt((180 - central) / 2)}°</Stat>
          <Stat name="APB üçgeni">{isDiameter ? "Dik üçgen (AB çap)" : inscribed < 90 ? "P açısı dar" : "P açısı geniş"}</Stat>
        </>
      }
    />
  );
}
