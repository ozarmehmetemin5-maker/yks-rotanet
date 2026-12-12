import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Eye, Hourglass, Pause, Play, Square, Timer, Trophy } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { fetchFocusSessions, fetchStudySessions } from "@/lib/data";
import { addDays, clock, focusResult, formatMinutes, istanbulDate, weekStart, type FocusSession } from "@/lib/study";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BarChart, PageHeader, ProgressRing, StatCard } from "@/components/charts";
import { ErrorState, LoadingState } from "@/components/common";
import { useConfirmation } from "@/components/confirmation";
import { CARD, useStudyRefresh } from "@/components/study-panels";

export const Route = createFileRoute("/_authenticated/odak")({
  head: () => ({
    meta: [
      { title: "Odak Modu – Kronometre ve geri sayım | SoruKampüs" },
      { name: "description", content: "Dikkat dağıtmayan çalışma ekranı: kronometre, geri sayım, hedef süre ve odak geçmişi." },
      { property: "og:title", content: "Odak Modu – SoruKampüs" },
      { property: "og:description", content: "Kronometre, geri sayım ve gerçek odak süresi takibi." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: FocusPage,
});

type Mode = "stopwatch" | "countdown";
type Phase = "setup" | "running" | "paused";
type FocusEvent = { type: "hidden" | "blur" | "return"; at: string; away_seconds?: number };
type Timing = { startedAt: Date; activeMs: number; segStart: number | null; awayMs: number; awayStart: number | null; distractions: number; events: FocusEvent[] };

const DAY = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const dayOf = (s: FocusSession) => istanbulDate(new Date(s.started_at));

function FocusPage() {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const qc = useQueryClient();
  const refreshStudy = useStudyRefresh();
  const confirmation = useConfirmation();
  const [mode, setMode] = useState<Mode>("stopwatch");
  const [target, setTarget] = useState("25");
  const [phase, setPhase] = useState<Phase>("setup");
  const [now, setNow] = useState(() => Date.now());
  const [warning, setWarning] = useState<string | null>(null);
  const timing = useRef<Timing | null>(null);
  const phaseRef = useRef<Phase>("setup");
  phaseRef.current = phase;

  const history = useQuery({ queryKey: ["focus", userId], queryFn: () => fetchFocusSessions(userId), enabled: !!userId });
  const study = useQuery({ queryKey: ["study", userId], queryFn: () => fetchStudySessions(userId), enabled: !!userId });
  const transferred = new Set((study.data ?? []).flatMap((s) => (s.focus_session_id ? [s.focus_session_id] : [])));

  const targetMinutes = (() => {
    const v = Number(target);
    return Number.isInteger(v) && v >= 1 && v <= 600 ? v : null;
  })();

  const transfer = useMutation({
    mutationFn: async (s: { id: string; minutes: number; date: string }) => {
      const { error } = await supabase.from("study_sessions").insert({ minutes: Math.min(720, s.minutes), source: "focus", focus_session_id: s.id, study_date: s.date, note: "Odak Modu" });
      if (error) throw new Error(error.code === "23505" ? "Bu oturum zaten aktarılmış." : error.message);
    },
    onSuccess: async () => { toast.success("Süre Çalışma Arenası’na aktarıldı."); await refreshStudy(); },
  });
  const askTransfer = (s: { id: string; minutes: number; date: string }) =>
    confirmation.ask({ title: "Süre Çalışma Arenası’na aktarılsın mı?", description: `Bu oturumdaki ${formatMinutes(s.minutes)} gerçek odak süren çalışma kayıtlarına ve sıralamana eklenecek.`, confirmLabel: "Evet, aktar", onConfirm: () => transfer.mutateAsync(s) });

  const save = useMutation({
    mutationFn: async (t: Timing) => {
      const result = focusResult(t.activeMs, t.awayMs);
      const { data, error } = await supabase.from("focus_sessions").insert({ mode, target_minutes: targetMinutes, started_at: t.startedAt.toISOString(), ended_at: new Date().toISOString(), elapsed_seconds: result.elapsed_seconds, focused_seconds: result.focused_seconds, distraction_count: t.distractions, events: t.events.slice(0, 200) }).select("id").single();
      if (error) throw new Error(error.message);
      return { id: data.id, ...result, date: istanbulDate(t.startedAt) };
    },
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: ["focus"] });
      toast.success(`Oturum kaydedildi: ${clock(r.focused_seconds)} gerçek odak.`);
      if (r.minutes >= 1) askTransfer({ id: r.id, minutes: r.minutes, date: r.date });
    },
    onError: (e) => toast.error("Oturum kaydedilemedi: " + e.message),
  });

  const markBack = useCallback(() => {
    const t = timing.current;
    if (!t || t.awayStart === null) return;
    const away = Date.now() - t.awayStart;
    t.awayMs += away;
    t.awayStart = null;
    const seconds = Math.round(away / 1000);
    t.events.push({ type: "return", at: new Date().toISOString(), away_seconds: seconds });
    setWarning(`Odak dışına çıktın: ${clock(seconds)} uzakta kaldın. Bu süre gerçek odak sürenden düşüldü.`);
  }, []);
  const markAway = useCallback((type: "hidden" | "blur") => {
    const t = timing.current;
    if (!t || phaseRef.current !== "running" || t.awayStart !== null) return;
    t.awayStart = Date.now();
    t.distractions += 1;
    t.events.push({ type, at: new Date().toISOString() });
  }, []);

  // Tab switches and leaving the window are browser events; nothing here blocks other apps.
  useEffect(() => {
    if (phase === "setup") return;
    const onVisibility = () => (document.visibilityState === "hidden" ? markAway("hidden") : markBack());
    const onBlur = () => { if (document.visibilityState === "visible") markAway("blur"); };
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", markBack);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", markBack);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [phase, markAway, markBack]);

  useEffect(() => {
    if (phase !== "running") return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [phase]);

  const start = () => {
    if (mode === "countdown" && targetMinutes === null) return void toast.error("Geri sayım için 1 ile 600 dakika arasında bir süre yaz.");
    timing.current = { startedAt: new Date(), activeMs: 0, segStart: Date.now(), awayMs: 0, awayStart: null, distractions: 0, events: [] };
    setWarning(null);
    setNow(Date.now());
    setPhase("running");
  };
  const closeSegment = () => {
    const t = timing.current;
    if (!t) return;
    markBack();
    if (t.segStart !== null) {
      t.activeMs += Date.now() - t.segStart;
      t.segStart = null;
    }
  };
  const pause = () => { closeSegment(); setPhase("paused"); };
  const resume = () => {
    if (timing.current) timing.current.segStart = Date.now();
    setNow(Date.now());
    setPhase("running");
  };
  const finish = useCallback(() => {
    const t = timing.current;
    if (!t) return;
    closeSegment();
    timing.current = null;
    setPhase("setup");
    if (t.activeMs < 10_000) return void toast.info("10 saniyeden kısa oturum kaydedilmedi.");
    save.mutate(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save]);

  const t = timing.current;
  const elapsedMs = t ? t.activeMs + (t.segStart !== null ? now - t.segStart : 0) : 0;
  const awayMs = t ? t.awayMs + (t.awayStart !== null ? now - t.awayStart : 0) : 0;
  const live = focusResult(elapsedMs, awayMs);
  const goalSeconds = targetMinutes !== null ? targetMinutes * 60 : null;
  const countdown = mode === "countdown" && goalSeconds !== null;
  const remaining = countdown ? Math.max(0, goalSeconds - live.elapsed_seconds) : 0;

  useEffect(() => {
    if (phase === "running" && countdown && remaining === 0) finish();
  }, [phase, countdown, remaining, finish]);

  if (!user || history.isPending) return <LoadingState />;
  if (history.isError) return <ErrorState message={history.error.message} onRetry={() => void history.refetch()} />;

  const today = istanbulDate();
  const start0 = weekStart(today);
  const perDay = new Map<string, number>();
  for (const s of history.data) perDay.set(dayOf(s), (perDay.get(dayOf(s)) ?? 0) + s.focused_seconds);
  const bars = DAY.map((label, i) => {
    const date = addDays(start0, i);
    return { label, value: Math.round((perDay.get(date) ?? 0) / 60), active: date === today };
  });
  const todaySeconds = perDay.get(today) ?? 0;
  const weekMinutes = bars.reduce((n, b) => n + b.value, 0);

  return (
    <div className="space-y-5">
      {confirmation.dialog}
      <PageHeader icon={Timer} title="Odak Modu" subtitle="Çalışma zamanı: süreyi başlat, sadece işine odaklan." />

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Eye} label="Bugünkü odak" value={formatMinutes(Math.round(todaySeconds / 60))} tone="primary" />
        <StatCard icon={Trophy} label="Bu hafta" value={formatMinutes(weekMinutes)} tone="violet" />
        <StatCard icon={CheckCircle2} label="Tamamlanan oturum" value={history.data.length} tone="success" />
        <StatCard icon={AlertTriangle} label="Bu hafta odaktan çıkma" value={history.data.filter((s) => dayOf(s) >= start0).reduce((n, s) => n + s.distraction_count, 0)} tone="gold" />
      </dl>

      <section className={`${CARD} grid gap-5 md:grid-cols-[auto_minmax(0,1fr)] md:items-center`}>
        <div className="mx-auto">
          <ProgressRing value={0} size={168} label="Süre başlamadı">
            <span className="text-3xl font-extrabold tabular-nums tracking-tight">{countdown ? clock(goalSeconds) : "00:00"}</span>
            <span className="text-xs text-muted-foreground">{mode === "countdown" ? "Geri sayım" : "Kronometre"}</span>
          </ProgressRing>
        </div>
        <div className="min-w-0 space-y-4">
          <div role="group" aria-label="Sayaç türü" className="grid max-w-sm grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
            {([["stopwatch", "Kronometre", Timer], ["countdown", "Geri sayım", Hourglass]] as const).map(([key, label, Icon]) => (
              <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)} className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl py-2 text-sm font-semibold transition-colors ${mode === key ? "bg-card text-primary shadow-card" : "text-muted-foreground"}`}><Icon className="size-4" /> {label}</button>
            ))}
          </div>
          <div>
            <label htmlFor="focus-target" className="text-sm font-semibold">Hedef süre (dakika)</label>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <Input id="focus-target" value={target} onChange={(e) => setTarget(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" className="w-24 text-base" />
              {[25, 45, 60, 90].map((m) => <button key={m} type="button" onClick={() => setTarget(String(m))} className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors ${target === String(m) ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/50"}`}>{m} dk</button>)}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">{mode === "countdown" ? "Süre dolunca oturum kendiliğinden biter." : "Kronometre sen bitirene kadar sayar; hedef yalnızca halkayı doldurur."}</p>
          </div>
          <Button size="lg" className="bg-brand h-12 w-full max-w-sm text-base shadow-glow" onClick={start} disabled={save.isPending}><Play className="size-5" /> Başlat</Button>
          <p className="text-xs text-muted-foreground">Sekme değiştirirsen ya da pencereden ayrılırsan uyarı görür ve kayda geçer. Bu ekran telefonundaki diğer uygulamaları engellemez.</p>
        </div>
      </section>

      <section className={CARD}>
        <h2 className="text-base font-bold tracking-tight">Haftalık odak istatistiği</h2>
        <div className="mt-4"><BarChart bars={bars} /></div>
      </section>

      <section className={CARD}>
        <h2 className="text-base font-bold tracking-tight">Odak geçmişi</h2>
        {history.data.length ? (
          <ul className="mt-3 space-y-2">
            {history.data.slice(0, 30).map((s) => {
              const minutes = Math.floor(s.focused_seconds / 60);
              return (
                <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border px-3 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{new Date(s.started_at).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })} · {s.mode === "countdown" ? "Geri sayım" : "Kronometre"}</span>
                    <span className="block truncate text-xs tabular-nums text-muted-foreground">Toplam {clock(s.elapsed_seconds)} · Gerçek odak {clock(s.focused_seconds)} · {s.distraction_count} kez odaktan çıkıldı</span>
                  </span>
                  {transferred.has(s.id) ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-success"><CheckCircle2 className="size-4" /> Aktarıldı</span>
                  ) : minutes >= 1 ? (
                    <Button size="sm" variant="outline" disabled={transfer.isPending} onClick={() => askTransfer({ id: s.id, minutes, date: dayOf(s) })}>Arenaya aktar</Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Henüz tamamlanmış odak oturumun yok.</p>
        )}
      </section>

      {/* Rendered on the body so the plain study screen covers the menus too. */}
      {phase !== "setup" ? createPortal(
        <div role="dialog" aria-modal="true" aria-label="Odak oturumu" className="bg-hero fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto px-5 py-8 text-hero-foreground">
          <span aria-hidden="true" className="breathe pointer-events-none absolute size-[28rem] max-w-full rounded-full bg-violet/30 blur-3xl" />
          <div className="relative flex w-full max-w-md flex-col items-center text-center">
            <p className="text-sm font-semibold uppercase tracking-widest text-hero-foreground/70">{phase === "paused" ? "Duraklatıldı" : countdown ? "Geri sayım" : "Kronometre"}</p>
            <div className="mt-5 rounded-full bg-hero-foreground/10 p-3 backdrop-blur-sm">
              <ProgressRing value={goalSeconds ? live.elapsed_seconds / goalSeconds : (live.elapsed_seconds % 60) / 60} size={260} stroke={12} label={`Geçen süre ${clock(live.elapsed_seconds)}`}>
                <span className="text-6xl font-extrabold tabular-nums tracking-tight">{clock(countdown ? remaining : live.elapsed_seconds)}</span>
                <span className="mt-1 text-sm text-hero-foreground/75">{countdown ? "kalan süre" : goalSeconds ? `hedef ${formatMinutes(goalSeconds / 60)}` : "geçen süre"}</span>
              </ProgressRing>
            </div>
            <dl className="mt-6 grid w-full grid-cols-3 gap-2 text-sm">
              {[["Toplam süre", clock(live.elapsed_seconds)], ["Gerçek odak", clock(live.focused_seconds)], ["Odaktan çıkma", String(t?.distractions ?? 0)]].map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-hero-foreground/10 px-2 py-3 backdrop-blur-sm"><dt className="text-xs text-hero-foreground/70">{k}</dt><dd className="mt-0.5 text-lg font-bold tabular-nums">{v}</dd></div>
              ))}
            </dl>
            {warning ? <p role="alert" className="animate-pop mt-4 grid w-full grid-cols-[auto_minmax(0,1fr)] items-start gap-2 rounded-2xl bg-gold px-3 py-2.5 text-left text-sm font-medium text-navy"><AlertTriangle className="mt-0.5 size-4 shrink-0" /> {warning}</p> : null}
            <div className="mt-6 grid w-full grid-cols-2 gap-3">
              {phase === "running" ? (
                <Button size="lg" variant="secondary" className="h-12 text-base" onClick={pause}><Pause className="size-5" /> Duraklat</Button>
              ) : (
                <Button size="lg" variant="secondary" className="h-12 text-base" onClick={resume}><Play className="size-5" /> Devam et</Button>
              )}
              <Button size="lg" className="h-12 bg-hero-foreground text-base text-navy hover:bg-hero-foreground/90" onClick={finish}><Square className="size-5" /> Bitir</Button>
            </div>
            <p className="mt-4 text-xs text-hero-foreground/65">Sekmeden ya da pencereden ayrıldığın süre gerçek odaktan düşülür.</p>
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
