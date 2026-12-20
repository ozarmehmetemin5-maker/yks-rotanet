import { useEffect, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Award, CalendarDays, CheckCircle2, Clock, Flame, ImagePlus, LineChart, Lock, Minus, Target, ThumbsUp, Trophy, UserPlus, X, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchProgress, fetchStudySessions, logSolved, type ProfileItem } from "@/lib/data";
import { formatMinutes, istanbulDate, minutesOn } from "@/lib/study";
import { BADGES, daysUntil, EMPTY_PROGRESS, goalPercent, istanbulHour, levelOf, percentChange, POINTS, streakAtRisk, weekChange, YKS_DATE, type BadgeId } from "@/lib/progress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CountUp, ProgressRing } from "./charts";
import { showPoints } from "./points-float";
import { ExportButton } from "./export-button";
import { buildWeeklyCard } from "@/lib/share-card";

const CARD = "min-w-0 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5";
const LABEL = "text-xs font-medium uppercase tracking-wider text-muted-foreground";

export const progressKey = (userId: string) => ["study", "progress", userId];

/** Everything the progress cards need: points, streak, goal and badges come computed from the database. */
export function useProgress(userId: string) {
  const today = istanbulDate();
  const study = useQuery({ queryKey: ["study", userId], queryFn: () => fetchStudySessions(userId), enabled: !!userId });
  const server = useQuery({ queryKey: progressKey(userId), queryFn: fetchProgress, enabled: !!userId });
  const p = server.data ?? EMPTY_PROGRESS;
  return { userId, today, sessions: study.data ?? [], ready: study.isSuccess && server.isSuccess, solvedToday: p.solvedToday, goal: p.goal, streak: p.streak, weekSolved: p.weekSolved, lastWeekSolved: p.lastWeekSolved, dailyDone: p.dailyDone, totals: p.counts, points: p.points, badges: p.badges };
}
export type ProgressData = ReturnType<typeof useProgress>;

export function TodaySkeleton() {
  return <div role="status" className="skeleton h-56 rounded-2xl sm:h-44"><span className="sr-only">Bugünkü hedef yükleniyor…</span></div>;
}

const STEPS = [1, 5, 10] as const;

/** Today's goal: the student sets a daily question count and logs what they solved; reaching it keeps the streak. */
export function TodayGoalCard({ profile, data }: { profile: ProfileItem; data: ProgressData }) {
  const qc = useQueryClient();
  const { sessions, today, solvedToday, goal, userId } = data;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(goal));
  const minutes = minutesOn(sessions, today);
  const done = solvedToday >= goal;
  const over = solvedToday > goal;
  const percent = goalPercent(solvedToday, goal);
  const [extra, setExtra] = useState("");
  const atRisk = streakAtRisk(data.streak, solvedToday, goal, istanbulHour());
  const log = useMutation({
    mutationFn: logSolved,
    onSuccess: (next, delta) => {
      qc.setQueryData(progressKey(userId), next);
      if (delta > 0 && next.solvedToday > solvedToday) showPoints((next.solvedToday - solvedToday) * POINTS.solved);
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (e) => toast.error(e.message),
  });
  const saveGoal = useMutation({
    mutationFn: async (value: number) => {
      const { error } = await supabase.from("profiles").update({ daily_goal_questions: value }).eq("id", userId);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => { setEditing(false); toast.success("Günlük soru hedefin güncellendi."); await qc.invalidateQueries({ queryKey: progressKey(userId) }); },
    onError: (e) => toast.error(e.message),
  });
  const onGoal = (e: FormEvent) => {
    e.preventDefault();
    const value = Number(draft);
    if (!Number.isInteger(value) || value < 1 || value > 200) return void toast.error("Hedefi 1 ile 200 soru arasında yaz.");
    saveGoal.mutate(value);
  };
  const stat = "min-w-0 px-2 text-center first:pl-0 last:pr-0";
  return (
    <section aria-labelledby="today-goal" data-done={done} data-over={over} className={`${CARD} transition-colors duration-300 ${over ? "animate-done border-gold/70 bg-gold/10" : done ? "animate-done border-success/60 bg-success/10" : ""}`}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 sm:gap-6">
        <ProgressRing value={solvedToday / goal} size={104} stroke={9} done={done} over={over} label={`Günlük hedefin yüzde ${percent} kadarı tamamlandı`}>
          <span className={`font-bold ${percent >= 1000 ? "text-base" : "text-xl"} ${over ? "text-gold" : done ? "text-success" : ""}`}>%{percent}</span>
          {done && !over ? <CheckCircle2 className="animate-pop size-5 text-success" aria-hidden="true" /> : null}
        </ProgressRing>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="today-goal" className={LABEL}>Bugünkü hedef</h2>
            {over ? <span className="animate-pop rounded-full border border-gold/70 bg-gold/15 px-2 py-0.5 text-xs font-semibold">Hedef aşıldı 🔥</span> : null}
          </div>
          <p className="mt-1 text-lg font-bold leading-snug tracking-tight sm:text-xl">{over ? `Hedefini ${solvedToday - goal} soru aştın.` : done ? "Bugünkü hedef tamam." : `Hedefe ${goal - solvedToday} soru kaldı.`}</p>
          {editing ? (
            <form onSubmit={onGoal} className="mt-1.5 grid grid-cols-[5rem_auto_auto] items-center gap-1.5">
              <Input autoFocus value={draft} onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" aria-label="Günlük soru hedefi" className="text-base" />
              <Button type="submit" size="sm" disabled={saveGoal.isPending}>Kaydet</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>Vazgeç</Button>
            </form>
          ) : (
            <p className="mt-0.5 text-sm text-muted-foreground">
              {solvedToday} / {goal} soru ·{" "}
              <button type="button" className="font-medium text-primary underline-offset-2 hover:underline" onClick={() => { setDraft(String(goal)); setEditing(true); }}>Hedefi değiştir</button>
            </p>
          )}
        </div>
      </div>
      <div role="group" aria-label="Bugün çözdüğün soruları ekle" className="mt-4 grid grid-cols-4 gap-2">
        <Button type="button" variant="outline" aria-label="1 soru geri al" disabled={log.isPending || solvedToday === 0} onClick={() => log.mutate(-1)}><Minus className="size-4" /></Button>
        {STEPS.map((n) => (
          <Button key={n} type="button" variant={n === 1 ? "default" : "secondary"} disabled={log.isPending} onClick={() => log.mutate(n)}>+{n} soru</Button>
        ))}
      </div>
      <form className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={(e) => { e.preventDefault(); const n = Number(extra); if (!Number.isInteger(n) || n < 1) return void toast.error("Eklemek istediğin soru sayısını yaz."); log.mutate(n, { onSuccess: () => setExtra("") }); }}>
        <Input value={extra} onChange={(e) => setExtra(e.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" placeholder="Başka bir sayı yaz" aria-label="Eklenecek soru sayısı" className="text-base" />
        <Button type="submit" variant="outline" disabled={log.isPending || !extra}>Ekle</Button>
      </form>
      <dl className="mt-4 grid grid-cols-3 divide-x divide-border border-t border-border pt-4">
        <div className={stat}><dt className="truncate text-xs text-muted-foreground">Günlük seri</dt><dd className="mt-0.5 inline-flex items-center gap-1 text-xl font-bold"><Flame className={`size-5 ${data.streak ? "fill-amber text-amber" : "text-muted-foreground"}`} aria-hidden="true" /><CountUp value={data.streak} /></dd></div>
        <div className={stat}><dt className="truncate text-xs text-muted-foreground">Çalışılan süre</dt><dd className="mt-0.5 truncate text-xl font-bold"><CountUp value={minutes} format={formatMinutes} /></dd></div>
        <div className={stat}><dt className="truncate text-xs text-muted-foreground">Bu hafta soru</dt><dd className="mt-0.5 text-xl font-bold"><CountUp value={data.weekSolved} /></dd></div>
      </dl>
      {atRisk ? <p role="status" className="mt-4 rounded-xl border border-amber/50 bg-amber/10 px-3 py-2 text-sm">{data.streak} günlük serin bugün bitiyor. Hedefine {goal - solvedToday} soru kaldı.</p> : null}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:flex">
        <Button asChild variant="outline"><Link to="/kesfet">Soru çöz</Link></Button>
        <Button asChild variant="outline"><Link to="/arena">Süre ekle <span className="sr-only">(günlük süre hedefi {formatMinutes(profile.daily_goal_minutes)})</span></Link></Button>
      </div>
    </section>
  );
}

/** Days left to the exam, calm and always visible on the home page. */
export function CountdownCard() {
  const days = daysUntil(YKS_DATE, istanbulDate());
  return (
    <section aria-label="YKS geri sayımı" className={`${CARD} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3`}>
      <div className="min-w-0">
        <h2 className={LABEL}>YKS’ye kalan</h2>
        <p className="mt-1 text-3xl font-bold tracking-tight">{days > 0 ? <>{days} <span className="text-base font-semibold text-muted-foreground">gün</span></> : days === 0 ? "Bugün" : "Tamamlandı"}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">TYT 19 Haziran 2027 · AYT 20 Haziran 2027</p>
      </div>
      <CalendarDays className="size-8 text-primary" aria-hidden="true" />
    </section>
  );
}

/** Weekly card: solved questions and study time against last week; on Sundays it reads as the week's closing summary. */
export function WeeklySummaryCard({ data, name }: { data: ProgressData; name?: string }) {
  const w = weekChange(data.sessions, data.today);
  const q = percentChange(data.weekSolved, data.lastWeekSolved);
  const sunday = new Date(`${data.today}T00:00:00Z`).getUTCDay() === 0;
  const up = (q ?? 0) > 0, down = (q ?? 0) < 0;
  const questions =
    q === null
      ? data.weekSolved ? `Bu hafta ${data.weekSolved} soru çözdün. Geçen hafta kayıt yoktu.` : "Bu hafta henüz soru kaydı yok. İlk sorunu ekle, haftayı başlat."
      : `Bu hafta ${data.weekSolved} soru çözdün, geçen haftaya göre %${Math.abs(q)} ${up ? "fazla" : down ? "az" : "fark yok"}.`.replace("%0 fark yok", "aynı")
  ;
  const time = w.percent === null ? `Çalışma süresi: ${formatMinutes(w.thisWeek)}.` : `Çalışma süresi: ${formatMinutes(w.thisWeek)} (%${Math.abs(w.percent)} ${w.percent >= 0 ? "fazla" : "az"}).`;
  return (
    <section aria-label="Haftalık özet" className={`${CARD} ${sunday ? "border-primary/50 bg-accent/50" : ""}`}>
      <h2 className={LABEL}>{sunday ? "Haftanın özeti" : "Haftalık özet"}</h2>
      <p className="mt-1 flex items-center gap-2 text-3xl font-bold tracking-tight">
        {data.weekSolved} <span className="text-base font-semibold text-muted-foreground">soru</span>
        {up ? <ArrowUp className="size-5 text-success" aria-hidden="true" /> : down ? <ArrowDown className="size-5 text-destructive" aria-hidden="true" /> : null}
      </p>
      <p className="mt-0.5 text-sm text-muted-foreground">{questions}</p>
      <p className="mt-0.5 text-sm text-muted-foreground">{time}</p>
      {name ? <div className="mt-3"><ExportButton label="Hikâye kartı hazırla" build={() => buildWeeklyCard({ name, solved: data.weekSolved, minutesText: formatMinutes(w.thisWeek), streak: data.streak, level: levelOf(data.points).name, url: window.location.origin })} /></div> : null}
    </section>
  );
}

/** Level name, points and the bar to the next level. */
export function LevelCard({ data }: { data: ProgressData }) {
  const level = levelOf(data.points);
  return (
    <section aria-label="Seviye" className={CARD}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <div className="min-w-0">
          <h2 className={LABEL}>Seviye {level.index + 1}</h2>
          <p className="mt-1 truncate text-2xl font-bold tracking-tight">{level.name}</p>
        </div>
        <p className="text-sm font-semibold"><CountUp value={data.points} /> puan</p>
      </div>
      <div role="progressbar" aria-label="Sonraki seviyeye ilerleme" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level.progress * 100)} className="mt-3 h-2 overflow-hidden rounded-full bg-secondary">
        <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.max(2, level.progress * 100)}%` }} />
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{level.next ? <>Sonraki seviye <strong className="text-foreground">{level.next.name}</strong> için {level.remaining.toLocaleString("tr-TR")} puan.</> : "En üst seviyedesin."}</p>
    </section>
  );
}

const BADGE_ICONS: Record<BadgeId, LucideIcon> = { "ilk-cozum": CheckCircle2, "ilk-paylasim": ImagePlus, "ilk-deneme": LineChart, "cozum-secildi": ThumbsUp, "seri-7": Flame, "saat-10": Clock, "soru-50": Target, "arena-ilk3": Trophy, davet: UserPlus };

export function BadgeList({ data }: { data: ProgressData }) {
  const earned = new Set(data.badges);
  return (
    <section aria-labelledby="badges" className={CARD}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h2 id="badges" className="text-base font-bold tracking-tight">Rozetler</h2>
        <span className="text-sm text-muted-foreground">{BADGES.filter((b) => earned.has(b.id)).length}/{BADGES.length}</span>
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {BADGES.map((b) => {
          const has = earned.has(b.id);
          const Icon = has ? BADGE_ICONS[b.id] : Lock;
          return (
            <li key={b.id} className={`grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5 rounded-xl border px-3 py-2.5 ${has ? "border-primary/40 bg-accent/60" : "border-border text-muted-foreground"}`}>
              <span className={`flex size-9 items-center justify-center rounded-full ${has ? "bg-primary text-primary-foreground" : "bg-muted"}`}><Icon className="size-4" aria-hidden="true" /></span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{b.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{has ? "Kazanıldı" : "Henüz kazanılmadı"}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** A short celebration card the first time a badge shows up as earned on this device. */
export function BadgeCelebration({ userId, data }: { userId: string; data: ProgressData }) {
  const [fresh, setFresh] = useState<BadgeId | null>(null);
  const earned = data.badges.join(",");
  useEffect(() => {
    if (!data.ready) return;
    const key = `rn-badges-${userId}`;
    try {
      const seen = localStorage.getItem(key);
      localStorage.setItem(key, earned);
      // The first visit only records what is already earned.
      if (seen === null) return;
      const before = new Set(seen.split(","));
      const added = earned.split(",").find((id) => id && !before.has(id));
      const badge = BADGES.find((b) => b.id === added);
      if (badge) setFresh(badge.id);
    } catch {
      /* storage unavailable */
    }
  }, [data.ready, earned, userId]);
  const badge = BADGES.find((b) => b.id === fresh);
  if (!badge) return null;
  return (
    <div role="status" className="animate-pop grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-primary/50 bg-accent p-4">
      <span className="animate-tap flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground"><Award className="size-5" aria-hidden="true" /></span>
      <p className="min-w-0 text-sm"><strong className="block text-base">Yeni rozet: {badge.name}</strong><span className="text-muted-foreground">{badge.text}</span></p>
      <Button variant="ghost" size="icon" aria-label="Kutlamayı kapat" onClick={() => setFresh(null)}><X className="size-4" /></Button>
    </div>
  );
}
