import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Award, CalendarDays, CheckCircle2, Clock, Flame, ImagePlus, LineChart, Lock, Target, X, type LucideIcon } from "lucide-react";
import { fetchProgressCounts, fetchStudySessions, type ProfileItem } from "@/lib/data";
import { formatMinutes, istanbulDate, minutesOn, streak, totalMinutes } from "@/lib/study";
import { BADGES, daysUntil, earnedBadges, istanbulHour, levelOf, longestStreak, pointsOf, streakAtRisk, weekChange, YKS_DATE, type BadgeId, type ProgressCounts } from "@/lib/progress";
import { Button } from "@/components/ui/button";
import { CountUp, ProgressRing } from "./charts";

const CARD = "min-w-0 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5";
const LABEL = "text-xs font-medium uppercase tracking-wider text-muted-foreground";

/** Everything the progress cards need, from the student's own rows. */
export function useProgress(userId: string) {
  const today = istanbulDate();
  const study = useQuery({ queryKey: ["study", userId], queryFn: () => fetchStudySessions(userId), enabled: !!userId });
  const counts = useQuery({ queryKey: ["study", "progress", userId, today], queryFn: () => fetchProgressCounts(userId, today), enabled: !!userId });
  const sessions = study.data ?? [];
  const totals: ProgressCounts = {
    solved: counts.data?.solved ?? 0,
    questions: counts.data?.questions ?? 0,
    trials: counts.data?.trials ?? 0,
    minutes: totalMinutes(sessions),
    longestStreak: longestStreak(sessions),
  };
  return { today, sessions, ready: study.isSuccess && counts.isSuccess, solvedToday: counts.data?.solvedToday ?? 0, totals, points: pointsOf(totals) };
}
export type ProgressData = ReturnType<typeof useProgress>;

export function TodaySkeleton() {
  return <div role="status" className="skeleton h-56 rounded-2xl sm:h-44"><span className="sr-only">Bugünkü hedef yükleniyor…</span></div>;
}

/** Today's goal: ring for study time, solved questions and the streak; turns green once the goal is reached. */
export function TodayGoalCard({ profile, data }: { profile: ProfileItem; data: ProgressData }) {
  const { sessions, today, solvedToday } = data;
  const goal = profile.daily_goal_minutes;
  const minutes = minutesOn(sessions, today);
  const done = minutes >= goal;
  const percent = Math.min(100, Math.round((minutes / goal) * 100));
  const run = streak(sessions, today);
  const atRisk = streakAtRisk(sessions, today, istanbulHour());
  const stat = "min-w-0 px-2 text-center first:pl-0 last:pr-0";
  return (
    <section aria-labelledby="today-goal" data-done={done} className={`${CARD} transition-colors duration-300 ${done ? "animate-done border-success/60 bg-success/10" : ""}`}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 sm:gap-6">
        <ProgressRing value={minutes / goal} size={104} stroke={9} done={done} label={`Günlük hedefin yüzde ${percent} kadarı tamamlandı`}>
          {done ? <CheckCircle2 className="animate-pop size-9 text-success" aria-hidden="true" /> : <span className="text-xl font-bold">%{percent}</span>}
        </ProgressRing>
        <div className="min-w-0">
          <h2 id="today-goal" className={LABEL}>Bugünkü hedef</h2>
          <p className="mt-1 text-lg font-bold leading-snug tracking-tight sm:text-xl">{done ? "Bugünkü hedef tamam." : `Hedefe ${formatMinutes(goal - minutes)} kaldı.`}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{formatMinutes(minutes)} / {formatMinutes(goal)}</p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-3 divide-x divide-border border-t border-border pt-4">
        <div className={stat}><dt className="truncate text-xs text-muted-foreground">Çözülen soru</dt><dd className="mt-0.5 text-xl font-bold"><CountUp value={solvedToday} /></dd></div>
        <div className={stat}><dt className="truncate text-xs text-muted-foreground">Çalışılan süre</dt><dd className="mt-0.5 truncate text-xl font-bold"><CountUp value={minutes} format={formatMinutes} /></dd></div>
        <div className={stat}><dt className="truncate text-xs text-muted-foreground">Günlük seri</dt><dd className="mt-0.5 inline-flex items-center gap-1 text-xl font-bold"><Flame className={`size-5 ${run ? "fill-amber text-amber" : "text-muted-foreground"}`} aria-hidden="true" /><CountUp value={run} /> <span className="text-sm font-medium text-muted-foreground">gün</span></dd></div>
      </dl>
      {atRisk ? <p role="status" className="mt-4 rounded-xl border border-amber/50 bg-amber/10 px-3 py-2 text-sm">{run} günlük serin bugün bitiyor. Kısa bir çalışma ekleyerek koruyabilirsin.</p> : null}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:flex">
        <Button asChild><Link to="/arena">Süre ekle</Link></Button>
        <Button asChild variant="outline"><Link to="/kesfet">Soru çöz</Link></Button>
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

/** "Bu hafta geçen haftadan %X daha fazla çalıştın." */
export function WeeklySummaryCard({ data }: { data: ProgressData }) {
  const w = weekChange(data.sessions, data.today);
  const up = (w.percent ?? 0) > 0, down = (w.percent ?? 0) < 0;
  const text =
    w.percent === null
      ? w.thisWeek ? "Geçen hafta kayıt yoktu; bu hafta iyi bir başlangıç yaptın." : "Bu hafta henüz çalışma yok. İlk süreni ekle, haftayı başlat."
      : up ? `Bu hafta geçen haftadan %${w.percent} daha fazla çalıştın.`
      : down ? `Bu hafta geçen haftadan %${Math.abs(w.percent)} daha az çalıştın. Hafta bitmedi, kapatabilirsin.`
      : "Bu hafta geçen haftayla aynı süreyi çalıştın.";
  return (
    <section aria-label="Haftalık özet" className={CARD}>
      <h2 className={LABEL}>Haftalık özet</h2>
      <p className="mt-1 flex items-center gap-2 text-3xl font-bold tracking-tight">
        {formatMinutes(w.thisWeek)}
        {up ? <ArrowUp className="size-5 text-success" aria-hidden="true" /> : down ? <ArrowDown className="size-5 text-destructive" aria-hidden="true" /> : null}
      </p>
      <p className="mt-0.5 text-sm text-muted-foreground">{text}</p>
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

const BADGE_ICONS: Record<BadgeId, LucideIcon> = { "ilk-cozum": CheckCircle2, "ilk-paylasim": ImagePlus, "ilk-deneme": LineChart, "seri-7": Flame, "saat-10": Clock, "soru-50": Target };

export function BadgeList({ data }: { data: ProgressData }) {
  const earned = new Set(earnedBadges(data.totals));
  return (
    <section aria-labelledby="badges" className={CARD}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h2 id="badges" className="text-base font-bold tracking-tight">Rozetler</h2>
        <span className="text-sm text-muted-foreground">{earned.size}/{BADGES.length}</span>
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
  const earned = earnedBadges(data.totals).join(",");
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
