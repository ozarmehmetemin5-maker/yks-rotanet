import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Coffee, Play, Square } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { fetchArenaSeat, fetchFocusGroup, fetchFocusSessions, fetchFocusSettings, fetchStudySessions } from "@/lib/data";
import { addDays, clock, focusResult, formatMinutes, istanbulDate, weekStart, type FocusSession } from "@/lib/study";
import { allSubjects, clockFull, compareYesterday, daySeconds, dayViolations, EMPTY_SETTINGS, goalPercent, isViolation, subjectSeconds, type FocusSettings, type GroupRow, type Subject } from "@/lib/focus";
import { Button } from "@/components/ui/button";
import { BarChart } from "@/components/charts";
import { ErrorState, LoadingState } from "@/components/common";
import { useConfirmation } from "@/components/confirmation";
import { useStudyRefresh } from "@/components/study-panels";
import { Dot, FOCUS_CARD, GroupPanel, SubjectPanel, ToolDock, ToolsPanel } from "@/components/focus-panels";

export const Route = createFileRoute("/_authenticated/odak")({
  head: () => ({
    meta: [
      { title: "Odak Modu – Ders sayaçları ve çalışma grubu | SoruKampüs" },
      { name: "description", content: "Ders bazlı kronometreler, izinli araçlar, odaktan çıkma uyarısı ve canlı çalışma grubu." },
      { property: "og:title", content: "Odak Modu – SoruKampüs" },
      { property: "og:description", content: "Ders bazlı sayaçlar ve canlı çalışma grubu." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: FocusPage,
});

type Phase = "idle" | "running" | "break" | "violation";
type FocusEvent = { type: "hidden" | "blur" | "tool" | "return"; at: string };
type Timing = { subject: Subject; target: number | null; startedAt: Date; activeMs: number; segStart: number | null; violations: number; events: FocusEvent[] };

const DAY = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const TARGETS = [null, 25, 45, 60, 90] as const;
const dayOf = (s: FocusSession) => istanbulDate(new Date(s.started_at));

/** Three short warning tones; the audio context is unlocked by the tap that starts the stopwatch. */
function alarm(ctx: AudioContext | null) {
  if (!ctx) return;
  try {
    for (const delay of [0, 0.22, 0.44]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.value = 880;
      gain.gain.value = 0.12;
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.14);
    }
  } catch { /* sound is optional */ }
}

function FocusPage() {
  const { user, profile } = useAuth();
  const userId = user?.id ?? "";
  const qc = useQueryClient();
  const refreshStudy = useStudyRefresh();
  const confirmation = useConfirmation();
  const [phase, setPhaseState] = useState<Phase>("idle");
  const [target, setTarget] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const timing = useRef<Timing | null>(null);
  const phaseRef = useRef<Phase>("idle");
  const allowedUntil = useRef(0);
  const allowedAway = useRef(false);
  const audio = useRef<AudioContext | null>(null);
  const setPhase = (p: Phase) => { phaseRef.current = p; setPhaseState(p); };

  // The charcoal and orange look belongs to this page only.
  useEffect(() => {
    document.documentElement.classList.add("theme-focus");
    return () => document.documentElement.classList.remove("theme-focus");
  }, []);

  const settingsKey = ["focus", "settings", userId];
  const history = useQuery({ queryKey: ["focus", userId], queryFn: () => fetchFocusSessions(userId), enabled: !!userId });
  const study = useQuery({ queryKey: ["study", userId], queryFn: () => fetchStudySessions(userId), enabled: !!userId });
  const settingsQuery = useQuery({ queryKey: settingsKey, queryFn: () => fetchFocusSettings(userId), enabled: !!userId });
  const group = useQuery({ queryKey: ["focus", "group"], queryFn: fetchFocusGroup, enabled: !!userId, refetchInterval: 15_000 });
  const seat = useQuery({ queryKey: ["arena", "seat", userId], queryFn: () => fetchArenaSeat(userId), enabled: !!userId });
  const settings = settingsQuery.data ?? EMPTY_SETTINGS;
  const transferred = new Set((study.data ?? []).flatMap((s) => (s.focus_session_id ? [s.focus_session_id] : [])));

  const saveSettings = useMutation({
    mutationFn: async (next: FocusSettings) => {
      const { error } = await supabase.from("focus_settings").upsert({ user_id: userId, subjects: next.subjects.map(({ name, color }) => ({ name, color })), links: next.links, tools: next.tools, note: next.note });
      if (error) throw new Error(error.message);
    },
    onError: (e) => { toast.error("Ayar kaydedilemedi: " + e.message); void qc.invalidateQueries({ queryKey: settingsKey }); },
  });

  /** Shows the change at once, then saves it. */
  const changeSettings = (next: FocusSettings) => { qc.setQueryData(settingsKey, next); saveSettings.mutate(next); };

  /** Tells the study group what the student is doing; a stale row reads as offline after 90 seconds. */
  const pushStatus = useCallback(async (status: "studying" | "break" | null) => {
    if (!userId) return;
    const t = timing.current;
    const result = status && t
      ? await supabase.from("focus_status").upsert({ user_id: userId, status, subject_name: t.subject.name, live_seconds: Math.min(86400, Math.floor((t.activeMs + (t.segStart !== null ? Date.now() - t.segStart : 0)) / 1000)) })
      : await supabase.from("focus_status").delete().eq("user_id", userId);
    if (result.error) console.warn("Odak durumu gönderilemedi:", result.error.message);
  }, [userId]);

  const transfer = useMutation({
    mutationFn: async (s: { id: string; minutes: number; date: string; subject: string }) => {
      const { error } = await supabase.from("study_sessions").insert({ minutes: Math.min(720, s.minutes), source: "focus", focus_session_id: s.id, study_date: s.date, note: s.subject ? `Odak Modu · ${s.subject}`.slice(0, 120) : "Odak Modu" });
      if (error) throw new Error(error.code === "23505" ? "Bu oturum zaten aktarılmış." : error.message);
    },
    onSuccess: async () => { toast.success("Süre Çalışma Arenası’na aktarıldı."); await refreshStudy(); },
  });
  const askTransfer = (s: { id: string; minutes: number; date: string; subject: string }) =>
    confirmation.ask({ title: "Süre Çalışma Arenası’na aktarılsın mı?", description: `Bu oturumdaki ${formatMinutes(s.minutes)} odak süren çalışma kayıtlarına ve arena sıralamana eklenecek.`, confirmLabel: "Evet, aktar", onConfirm: () => transfer.mutateAsync(s) });

  const save = useMutation({
    mutationFn: async (t: Timing) => {
      const result = focusResult(t.activeMs, 0);
      const { data, error } = await supabase.from("focus_sessions").insert({ mode: t.target ? "countdown" : "stopwatch", target_minutes: t.target, started_at: t.startedAt.toISOString(), ended_at: new Date().toISOString(), elapsed_seconds: result.elapsed_seconds, focused_seconds: result.focused_seconds, distraction_count: t.violations, events: t.events.slice(0, 200), subject_name: t.subject.name, subject_color: t.subject.color }).select("id").single();
      if (error) throw new Error(error.message);
      return { id: data.id, ...result, date: istanbulDate(t.startedAt), subject: t.subject.name };
    },
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: ["focus"] });
      toast.success(`${r.subject} oturumu kaydedildi: ${clockFull(r.focused_seconds)}.`);
      if (r.minutes >= 1) askTransfer({ id: r.id, minutes: r.minutes, date: r.date, subject: r.subject });
    },
    onError: (e) => toast.error("Oturum kaydedilemedi: " + e.message),
  });

  const closeSegment = (t: Timing) => {
    if (t.segStart !== null) {
      t.activeMs += Date.now() - t.segStart;
      t.segStart = null;
    }
  };

  /** Leaving the page while the stopwatch runs pauses it at once, unless an allowed tool was just opened. */
  const leave = useCallback((type: "hidden" | "blur") => {
    const t = timing.current;
    if (!t || allowedAway.current) return;
    const excused = Date.now() < allowedUntil.current;
    if (!isViolation(phaseRef.current === "running", excused)) {
      if (excused) { allowedAway.current = true; t.events.push({ type: "tool", at: new Date().toISOString() }); }
      return;
    }
    closeSegment(t);
    t.violations += 1;
    t.events.push({ type, at: new Date().toISOString() });
    phaseRef.current = "violation";
    setPhaseState("violation");
    alarm(audio.current);
    void pushStatus("break");
  }, [pushStatus]);
  const comeBack = useCallback(() => {
    allowedUntil.current = 0;
    if (allowedAway.current) {
      allowedAway.current = false;
      timing.current?.events.push({ type: "return", at: new Date().toISOString() });
    }
    setNow(Date.now());
  }, []);

  // Browser events only: they report that this page lost focus, they cannot block other apps.
  useEffect(() => {
    if (phase === "idle") return;
    const onVisibility = () => (document.visibilityState === "hidden" ? leave("hidden") : comeBack());
    // Focus moving into a viewer frame on this page also fires blur; the document still has focus then.
    const onBlur = () => setTimeout(() => { if (!document.hasFocus() && document.visibilityState === "visible") leave("blur"); }, 0);
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", comeBack);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", comeBack);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [phase, leave, comeBack]);

  useEffect(() => {
    if (phase !== "running") return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [phase]);

  // Heartbeat for the study group while a session is open.
  useEffect(() => {
    if (phase === "idle") return;
    const status = phase === "running" ? "studying" : "break";
    void pushStatus(status);
    const id = setInterval(() => void pushStatus(status), 30_000);
    return () => clearInterval(id);
  }, [phase, pushStatus]);
  useEffect(() => () => { if (timing.current) void pushStatus(null); }, [pushStatus]);

  const start = (subject: Subject) => {
    if (timing.current || save.isPending) return;
    try { audio.current ??= new AudioContext(); void audio.current.resume(); } catch { audio.current = null; }
    timing.current = { subject, target, startedAt: new Date(), activeMs: 0, segStart: Date.now(), violations: 0, events: [] };
    allowedUntil.current = 0;
    allowedAway.current = false;
    setNow(Date.now());
    setPhase("running");
  };
  const takeBreak = () => { if (timing.current) closeSegment(timing.current); setPhase("break"); };
  const resume = () => {
    if (timing.current) timing.current.segStart = Date.now();
    setNow(Date.now());
    setPhase("running");
  };
  const finish = useCallback(() => {
    const t = timing.current;
    if (!t) return;
    closeSegment(t);
    timing.current = null;
    phaseRef.current = "idle";
    setPhaseState("idle");
    void pushStatus(null).then(() => qc.invalidateQueries({ queryKey: ["focus", "group"] }));
    if (t.activeMs < 10_000) return void toast.info("10 saniyeden kısa oturum kaydedilmedi.");
    save.mutate(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save, pushStatus]);
  const allowLeave = () => { allowedUntil.current = Date.now() + 4000; };

  const t = timing.current;
  const liveSeconds = t ? Math.floor((t.activeMs + (t.segStart !== null ? now - t.segStart : 0)) / 1000) : 0;
  const goalSeconds = t?.target ? t.target * 60 : null;
  const remaining = goalSeconds !== null ? Math.max(0, goalSeconds - liveSeconds) : 0;
  useEffect(() => {
    if (phase === "running" && goalSeconds !== null && remaining === 0) finish();
  }, [phase, goalSeconds, remaining, finish]);

  if (!user || history.isPending) return <LoadingState />;
  if (history.isError) return <ErrorState message={history.error.message} onRetry={() => void history.refetch()} />;

  const today = istanbulDate();
  const start0 = weekStart(today);
  const savedToday = daySeconds(history.data, today);
  const todaySeconds = savedToday + liveSeconds;
  const goalMinutes = profile?.daily_goal_minutes ?? 0;
  const percent = goalPercent(todaySeconds, goalMinutes);
  const totals = subjectSeconds(history.data, today);
  if (t) totals.set(t.subject.name, (totals.get(t.subject.name) ?? 0) + liveSeconds);
  const violationsToday = dayViolations(history.data, today) + (t?.violations ?? 0);
  const bars = DAY.map((label, i) => {
    const date = addDays(start0, i);
    return { label, value: Math.round(daySeconds(history.data, date) / 60), active: date === today };
  });
  const me: GroupRow = { user_id: userId, display_name: profile?.display_name || profile?.username || "Sen", today_seconds: todaySeconds, status: phase === "running" ? "studying" : phase === "idle" ? "offline" : "break", subject_name: t?.subject.name ?? "" };

  return (
    <div className="space-y-4">
      {confirmation.dialog}

      <section className="bg-hero rounded-2xl border border-border px-4 py-6 text-center sm:py-8" aria-labelledby="focus-total">
        <h1 id="focus-total" className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Günlük Toplam Çalışma Süresi</h1>
        <p className="font-digital mt-2 text-[clamp(3rem,15vw,5.5rem)] leading-none tabular-nums text-foreground" aria-live="off">{clockFull(todaySeconds)}</p>
        <div className="mx-auto mt-5 max-w-md">
          <div role="progressbar" aria-label="Günlük hedef" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-1.5 overflow-hidden rounded-full bg-muted">
            <span className="bg-brand block h-full rounded-full transition-[width] duration-700" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-xs text-muted-foreground">
            <span className="truncate text-left">{goalMinutes ? `Hedef ${formatMinutes(goalMinutes)}` : "Günlük hedef belirlenmedi"}</span>
            <span className="font-semibold text-primary">%{percent} tamamlandı</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{compareYesterday(todaySeconds, daySeconds(history.data, addDays(today, -1)))} · Bugün {violationsToday} odaktan çıkma</p>
        </div>
      </section>

      <SubjectPanel
        subjects={allSubjects(settings.subjects)}
        custom={settings.subjects}
        totals={totals}
        onStart={start}
        onAdd={(s) => changeSettings({ ...settings, subjects: [...settings.subjects, s] })}
        onRemove={(name) => changeSettings({ ...settings, subjects: settings.subjects.filter((s) => s.name !== name) })}
      />

      <section className={FOCUS_CARD} aria-labelledby="focus-target">
        <h2 id="focus-target" className="text-base font-bold tracking-tight">Hedef süre</h2>
        <div role="radiogroup" aria-label="Hedef süre" className="mt-2 flex flex-wrap gap-2">
          {TARGETS.map((m) => <button key={m ?? 0} type="button" role="radio" aria-checked={target === m} onClick={() => setTarget(m)} className={`cursor-pointer rounded-full border px-3.5 py-2 text-sm font-semibold transition-colors ${target === m ? "border-primary bg-primary/15 text-primary" : "border-border hover:border-primary/50"}`}>{m ? `${m} dk` : "Serbest"}</button>)}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{target ? "Geri sayım: süre dolunca oturum kendiliğinden biter." : "Kronometre: sen bitirene kadar sayar."}</p>
      </section>

      <ToolsPanel settings={settings} onChange={changeSettings} />

      {group.isError ? <ErrorState message="Çalışma grubu yüklenemedi." onRetry={() => void group.refetch()} /> : <GroupPanel rows={group.data ?? []} me={me} inArena={seat.data ?? false} />}

      <section className={FOCUS_CARD}>
        <h2 className="text-base font-bold tracking-tight">Haftalık odak istatistiği</h2>
        <div className="mt-4"><BarChart bars={bars} /></div>
      </section>

      <section className={FOCUS_CARD}>
        <h2 className="text-base font-bold tracking-tight">Odak geçmişi</h2>
        {history.data.length ? (
          <ul className="mt-3 space-y-2">
            {history.data.slice(0, 30).map((s) => {
              const minutes = Math.floor(s.focused_seconds / 60);
              return (
                <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="flex min-w-0 items-center gap-2 font-semibold">{s.subject_name ? <Dot color={s.subject_color} className="size-2.5" /> : null}<span className="truncate">{s.subject_name || (s.mode === "countdown" ? "Geri sayım" : "Kronometre")} · {new Date(s.started_at).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</span></span>
                    <span className="block truncate text-xs tabular-nums text-muted-foreground">Odak {clock(s.focused_seconds)} · {s.distraction_count} kez odaktan çıkıldı</span>
                  </span>
                  {transferred.has(s.id) ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-success"><CheckCircle2 className="size-4" /> Aktarıldı</span>
                  ) : minutes >= 1 ? (
                    <Button size="sm" variant="outline" disabled={transfer.isPending} onClick={() => askTransfer({ id: s.id, minutes, date: dayOf(s), subject: s.subject_name })}>Arenaya aktar</Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Henüz tamamlanmış odak oturumun yok.</p>
        )}
      </section>

      {/* Rendered on the body so the focus screen covers the menus too. */}
      {phase !== "idle" && t ? createPortal(
        <div role="dialog" aria-modal="true" aria-label="Odak ekranı" className="fixed inset-0 z-50 overflow-y-auto bg-background text-foreground">
          <div className="mx-auto flex min-h-full w-full max-w-lg flex-col items-center px-5 py-8 text-center">
            <p className="flex max-w-full items-center gap-2.5 text-lg font-bold"><Dot color={t.subject.color} className="size-3.5" /><span className="truncate">{t.subject.name}</span></p>
            <p className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">{phase === "running" ? (goalSeconds !== null ? "Kalan süre" : "Odaktasın") : "Mola"}</p>
            <p className={`font-digital mt-6 text-[clamp(3.5rem,19vw,7rem)] leading-none tabular-nums ${phase === "running" ? "text-primary" : "text-muted-foreground"}`}>{clockFull(goalSeconds !== null ? remaining : liveSeconds)}</p>
            <dl className="mt-6 grid w-full grid-cols-3 gap-2 text-sm">
              {[["Bu oturum", clockFull(liveSeconds)], ["Bugün bu ders", clockFull(totals.get(t.subject.name) ?? 0)], ["İhlal", String(t.violations)]].map(([k, v]) => (
                <div key={k} className="min-w-0 rounded-xl bg-card px-2 py-3"><dt className="truncate text-xs text-muted-foreground">{k}</dt><dd className="font-digital mt-0.5 truncate text-base tabular-nums">{v}</dd></div>
              ))}
            </dl>
            <div className="mt-6 grid w-full grid-cols-2 gap-3">
              {phase === "running" ? (
                <Button size="lg" variant="secondary" className="h-13 text-base" onClick={takeBreak}><Coffee className="size-5" /> Mola Ver</Button>
              ) : (
                <Button size="lg" variant="secondary" className="h-13 text-base" onClick={resume}><Play className="size-5" /> Devam Et</Button>
              )}
              <Button size="lg" className="bg-brand h-13 text-base shadow-glow" onClick={finish}><Square className="size-5" /> Bitir</Button>
            </div>
            <div className="mt-8 w-full"><ToolDock settings={settings} onAllowedLeave={allowLeave} onSaveNote={(note) => changeSettings({ ...settings, note })} /></div>
            <p className="mt-6 text-xs text-muted-foreground">Bu sayfadan ayrılırsan sayaç durur ve ihlal yazılır.</p>
          </div>
          {phase === "violation" ? (
            <div role="alertdialog" aria-modal="true" aria-labelledby="focus-violation" className="animate-pop fixed inset-0 z-10 flex flex-col items-center justify-center bg-destructive px-6 text-center text-destructive-foreground">
              <AlertTriangle className="size-16" aria-hidden="true" />
              <h2 id="focus-violation" className="mt-4 text-3xl font-extrabold tracking-tight">Odaktan Çıktın!</h2>
              <p className="mt-2 text-lg font-semibold">İzin Verilmeyen Alan Algılandı</p>
              <p className="mt-3 max-w-sm text-sm opacity-90">Sayaç durduruldu. Bu oturumdaki ihlal sayın: <strong className="font-digital text-base">{t.violations}</strong></p>
              <div className="mt-7 grid w-full max-w-xs gap-3">
                <Button size="lg" className="h-13 bg-destructive-foreground text-base text-destructive hover:bg-destructive-foreground/90" onClick={resume}><Play className="size-5" /> Odağa Dön</Button>
                <Button size="lg" variant="ghost" className="h-12 text-base text-destructive-foreground hover:bg-destructive-foreground/15 hover:text-destructive-foreground" onClick={finish}>Oturumu Bitir</Button>
              </div>
            </div>
          ) : null}
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
