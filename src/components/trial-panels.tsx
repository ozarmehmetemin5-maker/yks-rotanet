import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowRight, ArrowUp, Copy, FileSpreadsheet, GraduationCap, Loader2, Sparkles, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchTrialTarget, type CoachLink, type Topic } from "@/lib/data";
import { averageRow, averages, GENERAL_TOPIC, NO_TRIALS_MESSAGE, num, progress, sectionNets, signed, tableHead, targetGap, tableRow, tacticsSchema, topTopics, trialsCsv, trialTotals, TRIAL_COUNT, type Marks, type Tactics, type Trial, type TrialSection, type TrialTrack } from "@/lib/trials";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LineChart } from "./charts";
import { ExportButton } from "./export-button";
import { useConfirmation } from "./confirmation";

const CARD = "min-w-0 rounded-3xl border border-border bg-card p-4 shadow-card sm:p-5";
const H2 = "text-base font-bold tracking-tight";

export function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className={CARD}>
      <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h2 className={H2}>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Delta({ value, unit, lowerIsBetter }: { value: number | null; unit?: string; lowerIsBetter?: boolean }) {
  if (value === null) return <span className="text-xs text-muted-foreground">Önceki deneme yok</span>;
  if (value === 0) return <span className="text-xs text-muted-foreground">Değişmedi</span>;
  const good = lowerIsBetter ? value < 0 : value > 0;
  const Arrow = value > 0 ? ArrowUp : ArrowDown;
  return <span className={`inline-flex flex-wrap items-center gap-x-1 text-xs font-semibold ${good ? "text-success" : "text-destructive"}`}><Arrow className="size-3.5" aria-hidden="true" />{signed(value)} {unit ?? "net"} <span className="font-normal text-muted-foreground">önceki denemeye göre</span></span>;
}

/** Net and time at a glance: the latest trial, its change, and the averages. */
export function SummaryCards({ track, trials }: { track: TrialTrack; trials: Trial[] }) {
  const p = progress(track, trials);
  const a = averages(track, trials);
  const card = (name: string, value: string, extra: ReactNode) => (
    <div className="min-w-0 rounded-2xl border border-border bg-card p-3 shadow-card">
      <dt className="text-xs text-muted-foreground">{name}</dt>
      <dd className="mt-0.5 text-xl font-extrabold tabular-nums tracking-tight">{value}</dd>
      <dd className="mt-0.5 min-h-4">{extra}</dd>
    </div>
  );
  return (
    <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {card("Son net", p ? num(p.lastNet) : "–", p ? <Delta value={p.netChange} /> : null)}
      {card("Son süre", p && p.last.duration_minutes !== null ? `${p.last.duration_minutes} dk` : "–", p ? <Delta value={p.minutesChange} unit="dk" lowerIsBetter /> : null)}
      {card("Ortalama net", a.count ? num(a.net) : "–", <span className="text-xs text-muted-foreground">{a.count}/{TRIAL_COUNT} deneme girildi</span>)}
      {card("Ortalama hata", a.count ? num(a.errors) : "–", a.count ? <span className="text-xs text-muted-foreground">Yanlış {num(a.wrong)} · Boş {num(a.blank)}</span> : null)}
    </dl>
  );
}

/** The trial sheet (TRIAL_COUNT rows); it scrolls sideways inside its own box so the page never does. */
export function TrialTable({ track, trials, selected, onPick, fileName }: { track: TrialTrack; trials: Trial[]; selected?: number; onPick?: (position: number) => void; fileName: string }) {
  const head = tableHead(track);
  const byPosition = new Map(trials.map((t) => [t.position, t]));
  const td = "whitespace-nowrap px-2.5 py-1.5 text-right tabular-nums";
  return (
    <Panel title={`${track.label} deneme tablosu`} action={<ExportButton label="Excel'e aktar" icon={<FileSpreadsheet className="size-4" />} disabled={!trials.length} build={async () => ({ blob: new Blob([trialsCsv(track, trials)], { type: "text/csv;charset=utf-8" }), filename: `${fileName}.csv` })} />}>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="min-w-full text-sm">
          <thead className="bg-secondary/60 text-xs text-muted-foreground">
            <tr>
              {head.map((h, i) => (
                <th key={h} scope="col" className={`whitespace-nowrap px-2.5 py-2 font-semibold ${i === 1 || i === 2 ? "text-left" : "text-right"}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: TRIAL_COUNT }, (_, i) => i + 1).map((position) => {
              const trial = byPosition.get(position);
              const cells = trial ? tableRow(track, trial) : [];
              return (
                <tr key={position} className={`border-t border-border ${selected === position ? "bg-accent/60" : ""}`}>
                  <th scope="row" className="px-2.5 py-1.5 text-right font-semibold tabular-nums">
                    {onPick ? <button type="button" className="rounded-md px-1.5 text-primary underline-offset-2 hover:underline" aria-label={`${position}. denemeyi aç`} onClick={() => onPick(position)}>{position}</button> : position}
                  </th>
                  {head.slice(1).map((h, i) => (
                    <td key={h} className={i < 2 ? "max-w-40 truncate px-2.5 py-1.5 text-left" : `${td} ${i === head.length - 2 ? "font-bold" : ""}`}>{cells[i + 1] || <span className="text-muted-foreground">–</span>}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          {trials.length ? (
            <tfoot className="border-t-2 border-border bg-secondary/60 font-semibold">
              <tr>
                {averageRow(track, trials).map((c, i) => (
                  <td key={head[i]} className={i === 0 ? "px-2.5 py-2 text-right" : td}>{c}</td>
                ))}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Net = soru sayısı − yanlış × 1,25 − boş. Y: yanlış, B: boş.</p>
    </Panel>
  );
}

/** Topics that cost the most, each with a link to practice questions. */
export function TopTopics({ track, trials, topics }: { track: TrialTrack; trials: Trial[]; topics: Topic[] }) {
  const rows = topTopics(track, trials);
  return (
    <Panel title="En çok yanlış/boş çıkan alt konular">
      {rows.length ? (
        <ul className="space-y-2">
          {rows.map((row) => {
            const subject = row.section.subject;
            const topic = subject ? topics.find((t) => t.exam_type === track.exam && t.subject === subject && t.name === row.topic) : undefined;
            const body = (
              <>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{row.topic === GENERAL_TOPIC ? `${row.section.label} (konu seçilmemiş)` : row.topic}</span>
                  <span className="block text-xs text-muted-foreground">{row.section.label} · Yanlış {row.wrong} · Boş {row.blank}</span>
                </span>
                {subject ? <ArrowRight className="size-4 shrink-0 text-primary" aria-label="Bu konunun sorularına git" /> : <span />}
              </>
            );
            const cls = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-border px-3 py-2";
            return (
              <li key={`${row.section.key}|${row.topic}`}>
                {subject ? (
                  <Link to="/kesfet" search={{ sinav: track.exam, ders: subject, ...(topic ? { konu: topic.id } : {}) }} className={`${cls} transition-colors hover:border-primary/50 hover:bg-accent`}>{body}</Link>
                ) : (
                  <div className={cls}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Henüz yanlış ya da boş girilmedi.</p>
      )}
    </Panel>
  );
}

/** Net of one subject across the trials; the student picks the subject. */
export function SectionNetChart({ track, trials }: { track: TrialTrack; trials: Trial[] }) {
  const [key, setKey] = useState(track.sections[0]?.key ?? "");
  const section = track.sections.find((x) => x.key === key) ?? track.sections[0];
  if (!section || track.sections.length < 2) return null;
  const points = sectionNets(track, trials, section.key);
  return (
    <Panel title="Ders bazlı net">
      <div role="group" aria-label="Ders seç" className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-2">
        {track.sections.map((x) => (
          <button key={x.key} type="button" aria-pressed={x.key === section.key} onClick={() => setKey(x.key)} className={`min-h-11 shrink-0 rounded-full border px-3.5 text-sm font-semibold transition-colors ${x.key === section.key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/50"}`}>{x.label}</button>
        ))}
      </div>
      {points.length ? (
        <>
          <LineChart points={points.map((x) => ({ label: `D${x.position}`, value: x.net }))} max={section.questions} />
          <p className="mt-2 text-xs text-muted-foreground">{section.label}: {section.questions} soru · son net <strong className="text-foreground">{num(points[points.length - 1]?.net ?? 0)}</strong></p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Deneme girdikçe {section.label} netin burada çizilir.</p>
      )}
    </Panel>
  );
}

/** Target programme and the net it needs, against the latest trial. Only the student writes it; a linked coach reads it. */
export function TargetCard({ track, trials, userId, editable }: { track: TrialTrack; trials: Trial[]; userId: string; editable: boolean }) {
  const qc = useQueryClient();
  const key = ["trials", "target", userId, track.key];
  const target = useQuery({ queryKey: key, queryFn: () => fetchTrialTarget(userId, track.key), enabled: !!userId });
  const [program, setProgram] = useState<string | null>(null);
  const [net, setNet] = useState<string | null>(null);
  const max = track.sections.reduce((n, x) => n + x.questions, 0);
  const save = useMutation({
    mutationFn: async (v: { program: string; target_net: number }) => {
      const { error } = await supabase.from("trial_targets").upsert({ user_id: userId, track: track.key, ...v, updated_at: new Date().toISOString() });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => { setProgram(null); setNet(null); toast.success("Hedefin kaydedildi."); await qc.invalidateQueries({ queryKey: key }); },
    onError: (e) => toast.error(e.message),
  });
  const saved = target.data ?? null;
  const gap = saved ? targetGap(track, trials, saved.target_net) : null;
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const value = Number((net ?? String(saved?.target_net ?? "")).replace(",", "."));
    if (!Number.isFinite(value) || value <= 0 || value > max) return void toast.error(`Hedef neti 0 ile ${max} arasında yaz.`);
    save.mutate({ program: (program ?? saved?.program ?? "").trim().slice(0, 120), target_net: value });
  };
  if (!editable && !saved) return null;
  return (
    <Panel title="Hedef bölüm karşılaştırması">
      {saved ? (
        <div className={`rounded-xl border px-3 py-3 ${gap?.reached ? "border-success/60 bg-success/10" : "border-border"}`}>
          <p className="truncate text-sm font-semibold">{saved.program || "Hedef bölüm"}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">Hedef net <strong className="text-foreground">{num(saved.target_net)}</strong>{gap ? <> · son netin <strong className="text-foreground">{num(gap.net)}</strong></> : null}</p>
          <p className="mt-1 text-base font-bold">{!gap ? "Karşılaştırma için bu alanda bir deneme gir." : gap.reached ? "Son denemende hedef netine ulaştın." : `Hedefe ${num(gap.gap)} net kaldı.`}</p>
          {gap ? <div role="progressbar" aria-label="Hedef nete yakınlık" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, Math.max(0, gap.net / saved.target_net)) * 100)} className="mt-2 h-2 overflow-hidden rounded-full bg-secondary"><div className={`h-full rounded-full ${gap.reached ? "bg-success" : "bg-primary"}`} style={{ width: `${Math.min(100, Math.max(2, (gap.net / saved.target_net) * 100))}%` }} /></div> : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Hedeflediğin bölümü ve o bölümün taban puanı için gereken neti yaz; her denemede ne kadar kaldığını gör.</p>
      )}
      {editable ? (
        <form onSubmit={onSubmit} className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_auto]">
          <Input value={program ?? saved?.program ?? ""} onChange={(e) => setProgram(e.target.value)} maxLength={120} placeholder="Hedef bölüm (örn. Hacettepe Tıp)" aria-label="Hedef bölüm" className="text-base" />
          <Input value={net ?? (saved ? String(saved.target_net).replace(".", ",") : "")} onChange={(e) => setNet(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 6))} inputMode="decimal" placeholder={`Hedef net (/${max})`} aria-label="Hedef net" className="text-base" />
          <Button type="submit" disabled={save.isPending}>{saved ? "Hedefi güncelle" : "Hedefi kaydet"}</Button>
        </form>
      ) : null}
      <p className="mt-2 text-xs text-muted-foreground">Taban puanına karşılık gelen neti rehber öğretmeninden ya da geçen yılın yerleştirme verilerinden alıp buraya yaz; Rotanet puan hesaplamaz.</p>
    </Panel>
  );
}

/** Coach view: where the mistakes sit per section, and how long each trial took. */
export function Distribution({ track, trials }: { track: TrialTrack; trials: Trial[] }) {
  const a = averages(track, trials);
  const sorted = [...trials].sort((x, y) => x.position - y.position);
  const longest = Math.max(1, ...sorted.map((t) => t.duration_minutes ?? 0));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Doğru / yanlış / boş dağılımı (deneme başına ortalama)">
        {a.count ? (
          <ul className="space-y-3">
            {track.sections.map((x, i) => {
              const avg = a.sections[i] ?? { wrong: 0, blank: 0, net: 0 };
              return (
                <li key={x.key}>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-sm">
                    <span className="truncate font-semibold">{x.label} <span className="font-normal text-muted-foreground">({x.questions} soru)</span></span>
                    <span className="tabular-nums text-muted-foreground">D {num(x.questions - avg.wrong - avg.blank)} · Y {num(avg.wrong)} · B {num(avg.blank)} · Net {num(avg.net)}</span>
                  </div>
                  <div className="mt-1 flex h-2.5 overflow-hidden rounded-full bg-secondary" role="img" aria-label={`${x.label}: ortalama ${num(x.questions - avg.wrong - avg.blank)} doğru, ${num(avg.wrong)} yanlış, ${num(avg.blank)} boş`}>
                    <span className="bg-success" style={{ width: `${((x.questions - avg.wrong - avg.blank) / x.questions) * 100}%` }} />
                    <span className="bg-like" style={{ width: `${(avg.wrong / x.questions) * 100}%` }} />
                    <span className="bg-muted-foreground/50" style={{ width: `${(avg.blank / x.questions) * 100}%` }} />
                  </div>
                </li>
              );
            })}
            <li className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span><span className="mr-1 inline-block size-2 rounded-full bg-success" />Doğru</span><span><span className="mr-1 inline-block size-2 rounded-full bg-like" />Yanlış</span><span><span className="mr-1 inline-block size-2 rounded-full bg-muted-foreground/50" />Boş</span></li>
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Bu alanda henüz deneme yok.</p>
        )}
      </Panel>
      <Panel title="Süre ve net (deneme deneme)">
        {sorted.length ? (
          <ul className="space-y-2">
            {sorted.map((t) => (
              <li key={t.position} className="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2 text-sm">
                <span className="font-semibold tabular-nums">D{t.position}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-secondary"><span className="block h-full rounded-full bg-primary" style={{ width: `${((t.duration_minutes ?? 0) / longest) * 100}%` }} /></span>
                <span className="whitespace-nowrap tabular-nums text-muted-foreground">{t.duration_minutes === null ? "süre yok" : `${t.duration_minutes} dk`} · net {num(trialTotals(track, t.errors).net)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Bu alanda henüz deneme yok.</p>
        )}
      </Panel>
    </div>
  );
}

/** Runs only on the button press; the server reads the saved trials itself. */
export function TacticBoxes({ track, trials, studentId, position, coachFirst }: { track: TrialTrack; trials: Trial[]; studentId?: string; position?: number; coachFirst?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [tactics, setTactics] = useState<Tactics | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const focus = position && trials.some((t) => t.position === position) ? position : undefined;
  const run = async () => {
    setProblem(null);
    if (!trials.length) return setProblem(NO_TRIALS_MESSAGE);
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Analiz için giriş yapmalısın.");
      const res = await fetch("/api/deneme-analizi", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ track: track.key, ...(studentId ? { studentId } : {}), ...(focus ? { position: focus } : {}) }),
      });
      const body: unknown = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : "Analiz şu an yapılamadı. Lütfen tekrar dene.");
      const parsed = tacticsSchema.safeParse(body);
      if (!parsed.success) throw new Error("Analiz okunamadı. Lütfen tekrar dene.");
      setTactics(parsed.data);
    } catch (e) {
      setProblem(e instanceof TypeError ? "Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene." : e instanceof Error ? e.message : "Analiz şu an yapılamadı.");
    } finally {
      setBusy(false);
    }
  };
  const box = (title: string, icon: ReactNode, items: string[]) => (
    <div className="min-w-0 rounded-2xl border border-primary/20 bg-accent/60 p-4">
      <h3 className="flex items-center gap-2 text-sm font-bold">{icon}{title}</h3>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
        {items.map((item) => <li key={item} className="break-words">{item}</li>)}
      </ul>
    </div>
  );
  const student = tactics ? box("Öğrenci İçin Taktik", <GraduationCap className="size-4 shrink-0 text-primary" />, tactics.student) : null;
  const coach = tactics ? box("Koç İçin Taktik", <UserRound className="size-4 shrink-0 text-primary" />, tactics.coach) : null;
  return (
    <Panel title="AI taktik analizi">
      <p className="text-sm text-muted-foreground">{track.label} tablosundaki netler, süreler ve konu hataları{focus ? ` (odak: ${focus}. deneme)` : ""} gönderilir; yalnızca düğmeye bastığında çalışır.</p>
      <Button type="button" className="mt-3" onClick={() => void run()} disabled={busy}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
        {busy ? "Analiz ediliyor…" : "AI ile Analiz Et"}
      </Button>
      {problem ? <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm">{problem}</p> : null}
      {tactics ? <div className="mt-4 grid gap-3 lg:grid-cols-2">{coachFirst ? <>{coach}{student}</> : <>{student}{coach}</>}</div> : null}
    </Panel>
  );
}

const STEP = "flex size-8 items-center justify-center rounded-lg border border-border bg-secondary/60 text-base font-bold transition-colors hover:bg-secondary disabled:opacity-40";

function Stepper({ label, value, canAdd, onChange }: { label: string; value: number; canAdd: boolean; onChange: (v: number) => void }) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-0.5">
      <button type="button" className={STEP} aria-label={`${label} azalt`} disabled={value === 0} onClick={() => onChange(value - 1)}>−</button>
      <span className="w-6 text-center text-sm font-bold tabular-nums">{value}</span>
      <button type="button" className={STEP} aria-label={`${label} arttır`} disabled={!canAdd} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}

function SectionMarks({ track, section, topics, marks, open, onChange }: { track: TrialTrack; section: TrialSection; topics: Topic[]; marks: Marks; open: boolean; onChange: (topic: string, pair: [number, number]) => void }) {
  const total = trialTotals(track, marks).sections.find((x) => x.key === section.key);
  const used = (total?.wrong ?? 0) + (total?.blank ?? 0);
  const names = [...(section.subject ? topics.filter((t) => t.exam_type === track.exam && t.subject === section.subject).map((t) => t.name) : []), GENERAL_TOPIC];
  // Marks on a topic that has since left the list stay visible so they can be corrected.
  for (const name of Object.keys(marks[section.key] ?? {})) if (!names.includes(name)) names.push(name);
  return (
    <details open={open} className="rounded-2xl border border-border">
      <summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2.5 text-sm">
        <span className="truncate font-semibold">{section.label} <span className="font-normal text-muted-foreground">· {section.questions} soru</span></span>
        <span className="whitespace-nowrap tabular-nums text-muted-foreground">Y {total?.wrong ?? 0} · B {total?.blank ?? 0} · Net {num(total?.net ?? section.questions)}</span>
      </summary>
      <div className="border-t border-border px-3 py-2">
        <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] gap-2 pb-1 text-center text-xs font-semibold text-muted-foreground"><span className="text-left">Alt konu</span><span>Yanlış</span><span>Boş</span></div>
        <ul className="divide-y divide-border">
          {names.map((name) => {
            const [wrong, blank] = marks[section.key]?.[name] ?? [0, 0];
            const label = name === GENERAL_TOPIC ? "Genel (konu seçmeden)" : name;
            return (
              <li key={name} className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-2 py-1.5">
                <span className="min-w-0 break-words text-sm">{label}</span>
                <Stepper label={`${section.label} ${label} yanlış`} value={wrong} canAdd={used < section.questions} onChange={(v) => onChange(name, [v, blank])} />
                <Stepper label={`${section.label} ${label} boş`} value={blank} canAdd={used < section.questions} onChange={(v) => onChange(name, [wrong, v])} />
              </li>
            );
          })}
        </ul>
      </div>
    </details>
  );
}

/** One trial, filled in two steps: its details, then wrong/blank per topic. Only the owner can save. */
export function TrialEntry({ track, position, trial, topics, userId }: { track: TrialTrack; position: number; trial: Trial | undefined; topics: Topic[]; userId: string }) {
  const qc = useQueryClient();
  const confirmation = useConfirmation();
  const [publisher, setPublisher] = useState(trial?.publisher ?? "");
  const [date, setDate] = useState(trial?.exam_date ?? "");
  const [minutes, setMinutes] = useState(trial?.duration_minutes?.toString() ?? "");
  const [marks, setMarks] = useState<Marks>(trial?.errors ?? {});
  const total = trialTotals(track, marks);
  const done = () => qc.invalidateQueries({ queryKey: ["trials"] });

  const save = useMutation({
    mutationFn: async () => {
      const m = minutes.trim() ? Number(minutes) : null;
      if (m !== null && (!Number.isInteger(m) || m < 1 || m > 600)) throw new Error("Süreyi 1 ile 600 dakika arasında bir tam sayı yaz.");
      const errors: Marks = {};
      for (const [section, rows] of Object.entries(marks)) {
        const kept = Object.entries(rows).filter(([, [w, b]]) => w + b > 0);
        if (kept.length) errors[section] = Object.fromEntries(kept);
      }
      const { error } = await supabase.from("trial_exams").upsert({ user_id: userId, track: track.key, position, publisher: publisher.trim().slice(0, 80), exam_date: date || null, duration_minutes: m, errors }, { onConflict: "user_id,track,position" });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success(`${position}. deneme kaydedildi.`); return done(); },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("trial_exams").delete().eq("user_id", userId).eq("track", track.key).eq("position", position);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { toast.success(`${position}. deneme silindi.`); return done(); },
  });
  const field = "min-w-0 space-y-1 text-sm font-medium";

  return (
    <Panel title={`${position}. deneme${trial ? "" : " (yeni)"}`} action={trial ? (
      <Button type="button" variant="ghost" size="sm" disabled={remove.isPending} onClick={() => confirmation.ask({ title: `${position}. deneme silinsin mi?`, description: `${track.label} alanındaki ${position}. denemenin yayın, süre ve tüm yanlış/boş kayıtları silinecek.`, danger: true, confirmLabel: "Evet, sil", onConfirm: () => remove.mutateAsync() })}>
        <Trash2 className="size-4" /> Sil
      </Button>
    ) : undefined}>
      {confirmation.dialog}
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">1. adım · Deneme bilgisi</h3>
      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className={`${field} col-span-2 sm:col-span-1`}>Yayın<Input value={publisher} maxLength={80} onChange={(e) => setPublisher(e.target.value)} placeholder="Örn. 3D Yayınları" className="text-base" /></label>
        <label className={field}>Tarih<Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="text-base" /></label>
        <label className={field}>Süre (dakika)<Input value={minutes} inputMode="numeric" onChange={(e) => setMinutes(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="45" className="text-base" /></label>
      </div>
      <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">2. adım · Yanlış ve boşlar</h3>
      <div className="mt-2 space-y-2">
        {track.sections.map((section, i) => (
          <SectionMarks key={section.key} track={track} section={section} topics={topics} marks={marks} open={i === 0} onChange={(topic, pair) => setMarks((prev) => ({ ...prev, [section.key]: { ...prev[section.key], [topic]: pair } }))} />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-secondary/60 px-3 py-2.5">
        <p className="text-sm tabular-nums"><span className="font-bold">Net {num(total.net)}</span> <span className="text-muted-foreground">· Yanlış {total.wrong} · Boş {total.blank} · Hata {total.errors} / {total.questions}</span></p>
        <Button type="button" onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending ? <Loader2 className="size-4 animate-spin" /> : null} Kaydet</Button>
      </div>
    </Panel>
  );
}

function useLinkRemoval() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("coach_links").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["coach"] }),
  });
}

/** Student side: join a coach with their code, or leave. */
export function MyCoaches({ links }: { links: CoachLink[] }) {
  const qc = useQueryClient();
  const confirmation = useConfirmation();
  const remove = useLinkRemoval();
  const [code, setCode] = useState("");
  const join = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("join_coach", { _code: code });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { setCode(""); toast.success("Koçuna bağlandın. Artık denemelerini ve çalışma süreni görebilir."); return qc.invalidateQueries({ queryKey: ["coach"] }); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Panel title="Koçum">
      {confirmation.dialog}
      {links.length ? (
        <ul className="mb-3 space-y-2">
          {links.map((l) => (
            <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm">
              <span className="truncate font-semibold">{l.coach_name}</span>
              <Button type="button" variant="ghost" size="sm" disabled={remove.isPending} onClick={() => confirmation.ask({ title: "Koçtan ayrılmak istiyor musun?", description: `${l.coach_name} artık denemelerini ve çalışma süreni göremeyecek. Kayıtların silinmez.`, danger: true, confirmLabel: "Evet, ayrıl", onConfirm: () => remove.mutateAsync(l.id) })}>Ayrıl</Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-3 text-sm text-muted-foreground">Koçunun verdiği kodu yaz; koçun deneme tablolarını ve çalışma süreni görür, değiştiremez.</p>
      )}
      <form className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={(e) => { e.preventDefault(); if (code.trim()) join.mutate(); }}>
        <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 12))} placeholder="Koç kodu" aria-label="Koç kodu" autoCapitalize="characters" autoComplete="off" className="text-base" />
        <Button type="submit" variant="outline" disabled={join.isPending || !code.trim()}>Koça bağlan</Button>
      </form>
    </Panel>
  );
}

/** Coach side: the code to hand out and the students who joined with it. */
export function CoachRoster({ code, students, selectedId, onPick }: { code: string | null; students: CoachLink[]; selectedId: string | undefined; onPick: (studentId: string) => void }) {
  const qc = useQueryClient();
  const confirmation = useConfirmation();
  const remove = useLinkRemoval();
  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("coach_codes").insert({});
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["coach"] }),
    onError: (e) => toast.error(e.message),
  });
  return (
    <Panel title="Öğrencilerim">
      {confirmation.dialog}
      {code ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-2xl bg-secondary/60 px-3 py-2.5">
          <p className="min-w-0 text-sm"><span className="text-muted-foreground">Koç kodun: </span><span className="font-mono text-base font-bold tracking-widest">{code}</span></p>
          <Button type="button" variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(code).then(() => toast.success("Kod kopyalandı."), () => toast.error("Kod kopyalanamadı."))}><Copy className="size-4" /> Kopyala</Button>
        </div>
      ) : (
        <Button type="button" onClick={() => create.mutate()} disabled={create.isPending}>Koç kodu oluştur</Button>
      )}
      <p className="mt-2 text-sm text-muted-foreground">{code ? "Bu kodu öğrencilerine ver; Öğrenci Takip’teki “Koçum” kutusuna yazınca listene eklenirler. Yönetici de sana öğrenci atayabilir." : "Kod oluştur ve öğrencilerine ver; kodu yazan her öğrenci listene eklenir."}</p>
      {students.length ? (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {students.map((l) => {
            const active = l.student_id === selectedId;
            return (
              <li key={l.id} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1 rounded-xl border pl-1 ${active ? "border-primary bg-accent/60" : "border-border"}`}>
                <button type="button" aria-pressed={active} className="min-w-0 truncate rounded-lg px-2 py-2.5 text-left text-sm font-semibold" onClick={() => onPick(l.student_id)}>{l.student_name}</button>
                <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`${l.student_name} listeden çıkar`} disabled={remove.isPending} onClick={() => confirmation.ask({ title: "Öğrenci listeden çıkarılsın mı?", description: `${l.student_name} adlı öğrencinin denemelerini artık göremeyeceksin. Öğrencinin kayıtları silinmez.`, danger: true, confirmLabel: "Evet, çıkar", onConfirm: () => remove.mutateAsync(l.id) })}><Trash2 className="size-4" /></Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm font-medium">Henüz bağlı öğrencin yok.</p>
      )}
    </Panel>
  );
}
