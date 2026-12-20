import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Flame, Target, Timer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchCoachNotes, type CoachLink } from "@/lib/data";
import { timeAgo } from "@/lib/constants";
import { goalPercent } from "@/lib/progress";
import { formatMinutes, goalDays, minutesOn, streak, weekBars, weekMinutes, type StudySession } from "@/lib/study";
import { num, trialTotals, type Trial, type TrialTrack } from "@/lib/trials";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { BarChart, LineChart, StatCard } from "./charts";
import { useConfirmation } from "./confirmation";
import { Panel } from "./trial-panels";

/** Net of every entered trial, in order. */
export function NetChart({ track, trials }: { track: TrialTrack; trials: Trial[] }) {
  const sorted = [...trials].sort((a, b) => a.position - b.position);
  const totals = sorted.map((t) => ({ t, total: trialTotals(track, t.errors) }));
  const best = totals.reduce<number | null>((m, x) => (m === null || x.total.net > m ? x.total.net : m), null);
  return (
    <Panel title="Net gelişimi">
      {sorted.length ? (
        <>
          <LineChart points={totals.map((x) => ({ label: `D${x.t.position}`, value: x.total.net }))} max={totals[0]?.total.questions ?? 1} />
          <p className="mt-2 text-xs text-muted-foreground">En yüksek net: <strong className="text-foreground">{best === null ? "–" : num(best)}</strong> · {sorted.length} deneme</p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Deneme girdikçe net grafiğin burada çizilir.</p>
      )}
    </Panel>
  );
}

/** Study time at a glance; goals show only where the viewer can know them (the student's own screen). */
export function StudyOverview({ sessions, today, dailyGoal, weeklyGoal }: { sessions: StudySession[]; today: string; dailyGoal?: number; weeklyGoal?: number }) {
  const bars = weekBars(sessions, today);
  const week = weekMinutes(sessions, today);
  return (
    <Panel title="Çalışma süresi ve hedefler">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Timer} label="Bugün" value={formatMinutes(minutesOn(sessions, today))} {...(dailyGoal ? { hint: `Günlük hedef ${formatMinutes(dailyGoal)}` } : {})} />
        <StatCard icon={Target} label="Bu hafta" value={formatMinutes(week)} tone="violet" {...(weeklyGoal ? { hint: `Haftalık hedefin %${goalPercent(week, weeklyGoal)}’i` } : {})} />
        <StatCard icon={Flame} label="Çalışma serisi" value={`${streak(sessions, today)} gün`} tone="gold" />
        {dailyGoal ? <StatCard icon={CalendarCheck} label="Tamamlanan hedef" value={`${goalDays(sessions, dailyGoal)} gün`} tone="success" hint="Günlük hedefe ulaşılan günler" /> : <StatCard icon={CalendarCheck} label="Çalışılan gün" value={`${new Set(sessions.map((s) => s.study_date)).size} gün`} tone="success" />}
      </dl>
      <div className="mt-5">
        <BarChart bars={bars.map((b) => ({ label: b.label, value: b.minutes, active: b.date === today }))} {...(dailyGoal ? { goal: dailyGoal } : {})} />
      </div>
      {weeklyGoal ? (
        <div className="mt-4">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2 text-xs font-medium">
            <span className="inline-flex items-center gap-2">Haftalık hedef{week > weeklyGoal ? <span className="rounded-full border border-gold/70 bg-gold/15 px-2 py-0.5 font-semibold">Hedef aşıldı 🔥</span> : null}</span>
            <span className="tabular-nums text-muted-foreground">{formatMinutes(week)} / {formatMinutes(weeklyGoal)} · %{goalPercent(week, weeklyGoal)}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-valuemin={0} aria-valuemax={weeklyGoal} aria-valuenow={week} aria-valuetext={`Yüzde ${goalPercent(week, weeklyGoal)}`} aria-label="Haftalık hedef"><span className={`block h-full rounded-full transition-[width,background-color] duration-700 ${week > weeklyGoal ? "bg-gold" : week === weeklyGoal ? "bg-success" : "bg-brand"}`} style={{ width: `${Math.min(100, (week / weeklyGoal) * 100)}%` }} /></div>
        </div>
      ) : null}
    </Panel>
  );
}

/** A coach's notes and study plan for one student. The coach writes and deletes; the student reads. */
export function CoachNotes({ studentId, userId, links }: { studentId: string; userId: string; links: CoachLink[] }) {
  const qc = useQueryClient();
  const confirmation = useConfirmation();
  const [text, setText] = useState("");
  const coaching = userId !== studentId;
  const notes = useQuery({ queryKey: ["coach", "notes", studentId], queryFn: () => fetchCoachNotes(studentId) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["coach", "notes"] });
  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("coach_notes").insert({ student_id: studentId, content: text.trim() });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => { setText(""); toast.success("Not öğrenciye iletildi."); await refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("coach_notes").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
  });
  const coachName = (id: string) => links.find((l) => l.coach_id === id && l.student_id === studentId)?.coach_name ?? "Koç";
  return (
    <Panel title={coaching ? "Öğrenciye özel öneriler ve çalışma planı" : "Koçumun önerileri ve çalışma planım"}>
      {confirmation.dialog}
      {coaching ? (
        <form className="mb-3 grid gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) add.mutate(); }}>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={3} placeholder="Bu hafta için öneri ya da çalışma planı yaz…" aria-label="Öğrenciye not" className="text-base" />
          <Button type="submit" className="justify-self-start" disabled={add.isPending || !text.trim()}>{add.isPending ? "Gönderiliyor…" : "Notu gönder"}</Button>
        </form>
      ) : null}
      {notes.isPending ? (
        <p className="text-sm text-muted-foreground">Yükleniyor…</p>
      ) : notes.isError ? (
        <p role="alert" className="text-sm text-destructive">{notes.error.message}</p>
      ) : notes.data.length ? (
        <ul className="space-y-2">
          {notes.data.map((n) => (
            <li key={n.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-2xl border border-border bg-accent/40 px-3.5 py-2.5 text-sm">
              <span className="min-w-0">
                <span className="block text-xs text-muted-foreground">{n.coach_id === userId ? "Sen" : coachName(n.coach_id)} · {timeAgo(n.created_at)}</span>
                <span className="mt-0.5 block whitespace-pre-wrap break-words">{n.content}</span>
              </span>
              {n.coach_id === userId ? <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Notu sil" onClick={() => confirmation.ask({ title: "Not silinsin mi?", description: "Öğrenci bu notu artık göremeyecek.", danger: true, confirmLabel: "Evet, sil", onConfirm: () => remove.mutateAsync(n.id) })}><Trash2 className="size-4" /></Button> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{coaching ? "Bu öğrenciye henüz not yazmadın." : "Koçun not yazdığında burada görünür."}</p>
      )}
    </Panel>
  );
}
