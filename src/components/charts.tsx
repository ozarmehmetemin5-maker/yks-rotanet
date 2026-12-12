import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** Counts up to the value once it is known; jumps straight there for reduced-motion users. */
export function CountUp({ value, format }: { value: number; format?: (v: number) => string }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    if (start === value || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      from.current = value;
      setShown(value);
      return;
    }
    let frame = 0;
    const began = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - began) / 700);
      const current = Math.round(start + (value - start) * (1 - (1 - t) ** 3));
      from.current = current;
      setShown(current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span className="tabular-nums">{format ? format(shown) : shown.toLocaleString("tr-TR")}</span>;
}

const TONES = {
  primary: "bg-primary/10 text-primary",
  violet: "bg-violet/10 text-violet",
  gold: "bg-gold/20 text-foreground",
  success: "bg-success/15 text-success",
} as const;

export function StatCard({ icon: Icon, label, value, hint, tone = "primary" }: { icon: LucideIcon; label: string; value: ReactNode; hint?: ReactNode; tone?: keyof typeof TONES }) {
  return (
    <div className="lift min-w-0 rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${TONES[tone]}`}><Icon className="size-4.5" /></span>
      </div>
      <p className="mt-1 truncate text-2xl font-extrabold tracking-tight">{value}</p>
      {hint ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export type Bar = { label: string; value: number; active?: boolean; title?: string };

/** Plain bars that grow from the floor; `goal` draws a dashed target line. */
export function BarChart({ bars, goal, unit = "dk", height = 140 }: { bars: Bar[]; goal?: number; unit?: string; height?: number }) {
  const top = Math.max(1, goal ?? 0, ...bars.map((b) => b.value));
  return (
    <div role="img" aria-label={bars.map((b) => `${b.label}: ${b.value} ${unit}`).join(", ")}>
      <div className="relative flex items-end gap-1.5 sm:gap-3" style={{ height }}>
        {goal ? <span className="pointer-events-none absolute inset-x-0 border-t border-dashed border-violet/60" style={{ bottom: `${(goal / top) * 100}%` }}><span className="absolute -top-4 right-0 text-[10px] font-semibold text-violet">Hedef {goal} {unit}</span></span> : null}
        {bars.map((b) => (
          <div key={b.label} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={b.title ?? `${b.value} ${unit}`}>
            <span className="mb-1 truncate text-center text-[10px] font-semibold tabular-nums text-muted-foreground">{b.value || ""}</span>
            <span className={`block w-full rounded-t-lg transition-[height] duration-700 ease-out ${b.active ? "bg-brand" : "bg-primary/25"}`} style={{ height: `${Math.max(b.value ? 4 : 1.5, (b.value / top) * 82)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5 sm:gap-3">
        {bars.map((b) => <span key={b.label} className={`min-w-0 flex-1 truncate text-center text-[11px] ${b.active ? "font-bold text-primary" : "text-muted-foreground"}`}>{b.label}</span>)}
      </div>
    </div>
  );
}

export type Point = { label: string; value: number };

/** A line over evenly spaced points with a soft area beneath it. */
export function LineChart({ points, max, unit = "" }: { points: Point[]; max?: number; unit?: string }) {
  const id = useId();
  const W = 600, H = 220, PAD = 34;
  const top = Math.max(1, max ?? 0, ...points.map((p) => p.value));
  const low = Math.min(0, ...points.map((p) => p.value));
  const x = (i: number) => (points.length === 1 ? W / 2 : PAD + (i * (W - PAD * 2)) / (points.length - 1));
  const y = (v: number) => H - PAD - ((v - low) / (top - low)) * (H - PAD * 2);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={points.map((p) => `${p.label}: ${p.value}${unit}`).join(", ")}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--primary)" stopOpacity="0.3" />
          <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 0.5, 1].map((t) => <line key={t} x1={PAD} x2={W - PAD} y1={PAD + t * (H - PAD * 2)} y2={PAD + t * (H - PAD * 2)} stroke="var(--border)" strokeDasharray="4 4" />)}
      {points.length > 1 ? <path d={`${line} L${x(points.length - 1)},${H - PAD} L${x(0)},${H - PAD} Z`} fill={`url(#${id})`} /> : null}
      <path d={line} fill="none" stroke="var(--primary)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((p, i) => (
        <g key={p.label}>
          <circle cx={x(i)} cy={y(p.value)} r="4.5" fill="var(--card)" stroke="var(--violet)" strokeWidth="2.5" />
          <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="17" fill="var(--muted-foreground)">{p.label}</text>
          {points.length <= 12 ? <text x={x(i)} y={y(p.value) - 11} textAnchor="middle" fontSize="17" fontWeight="700" fill="var(--foreground)">{p.value.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}</text> : null}
        </g>
      ))}
    </svg>
  );
}

/** A circular gauge; `value` runs from 0 to 1. */
export function ProgressRing({ value, size = 132, stroke = 10, children, label }: { value: number; size?: number; stroke?: number; children?: ReactNode; label: string }) {
  const id = useId();
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--primary)" />
            <stop offset="1" stopColor="var(--violet)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--secondary)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${id})`} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} style={{ transition: "stroke-dashoffset 0.8s ease" }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

export function PageHeader({ title, subtitle, icon: Icon, action }: { title: string; subtitle: string; icon: LucideIcon; action?: ReactNode }) {
  return (
    <header className="bg-hero relative overflow-hidden rounded-3xl px-5 py-6 text-hero-foreground shadow-card sm:px-8 sm:py-8">
      <span aria-hidden="true" className="breathe pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-violet/40 blur-3xl" />
      <div className="relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-hero-foreground/15 backdrop-blur-sm sm:size-14"><Icon className="size-6 sm:size-7" /></span>
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
          <p className="mt-1 text-sm text-hero-foreground/80 sm:text-base">{subtitle}</p>
        </div>
        {action ? <div className="col-span-2 sm:col-span-1">{action}</div> : null}
      </div>
    </header>
  );
}
