import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Crown, Pencil, Timer, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { showPoints } from "./points-float";
import { POINTS } from "@/lib/progress";
import { supabase } from "@/integrations/supabase/client";
import { formatMinutes, type Period, type RankedRow, type StudySession } from "@/lib/study";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "./common";
import { useConfirmation } from "./confirmation";

export const CARD = "min-w-0 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5";

/** Every screen that shows study minutes or the ranking refreshes after a change. */
export function useStudyRefresh() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: ["study"] }), qc.invalidateQueries({ queryKey: ["arena"] })]);
}

/** Add, correct and delete the student's own study minutes for today. */
export function StudyLogger({ today, sessions }: { today: string; sessions: StudySession[] }) {
  const refresh = useStudyRefresh();
  const confirmation = useConfirmation();
  const [minutes, setMinutes] = useState("");
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null);
  const todays = sessions.filter((s) => s.study_date === today);

  const add = useMutation({
    mutationFn: async (value: number) => {
      const { error } = await supabase.from("study_sessions").insert({ minutes: value, note: note.trim().slice(0, 120), study_date: today });
      if (error) throw new Error(error.message);
    },
    onSuccess: async (_d, value) => { setMinutes(""); setNote(""); toast.success(`${formatMinutes(value)} çalışma eklendi.`); showPoints(Math.floor(value / POINTS.minutesPerPoint)); await refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const update = useMutation({
    mutationFn: async ({ id, value }: { id: string; value: number }) => {
      const { error } = await supabase.from("study_sessions").update({ minutes: value }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => { setEditing(null); toast.success("Çalışma süresi güncellendi."); await refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("study_sessions").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => { toast.success("Çalışma kaydı silindi."); await refresh(); },
  });

  const parse = (text: string) => {
    const value = Number(text);
    return Number.isInteger(value) && value >= 1 && value <= 720 ? value : null;
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const value = parse(minutes);
    if (value === null) return void toast.error("Süreyi 1 ile 720 dakika arasında yaz.");
    add.mutate(value);
  };

  return (
    <section className={CARD}>
      {confirmation.dialog}
      <h2 className="text-base font-bold tracking-tight">Çalışma süreni ekle</h2>
      <p className="mt-1 text-sm text-muted-foreground">Bugün çalıştığın süreyi dakika olarak yaz; sıralaman kendiliğinden güncellenir.</p>
      <form onSubmit={onSubmit} className="mt-3 grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-2 sm:grid-cols-[7rem_minmax(0,1fr)_auto]">
        <Input value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" placeholder="Dakika" aria-label="Çalışma süresi (dakika)" className="text-base" />
        <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="Ne çalıştın? (isteğe bağlı)" aria-label="Çalışma notu" className="text-base" />
        <Button type="submit" disabled={add.isPending || !minutes} className="col-span-2 sm:col-span-1">{add.isPending ? "Ekleniyor…" : "Süre ekle"}</Button>
      </form>
      {todays.length ? (
        <ul className="mt-4 space-y-2">
          {todays.map((s) => (
            <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm">
              {editing?.id === s.id ? (
                <form className="grid grid-cols-[5rem_auto_auto] items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); const value = parse(editing.value); if (value === null) return void toast.error("Süreyi 1 ile 720 dakika arasında yaz."); update.mutate({ id: s.id, value }); }}>
                  <Input autoFocus value={editing.value} onChange={(e) => setEditing({ id: s.id, value: e.target.value.replace(/\D/g, "").slice(0, 3) })} inputMode="numeric" aria-label="Yeni süre (dakika)" className="h-8 text-base" />
                  <Button type="submit" size="icon" className="size-8" aria-label="Süreyi kaydet" disabled={update.isPending}><Check className="size-4" /></Button>
                  <Button type="button" size="icon" variant="ghost" className="size-8" aria-label="Vazgeç" onClick={() => setEditing(null)}><X className="size-4" /></Button>
                </form>
              ) : (
                <span className="min-w-0 truncate"><strong className="tabular-nums">{formatMinutes(s.minutes)}</strong>{s.source === "focus" ? <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground"><Timer className="size-3" /> Odak</span> : null}{s.note ? <span className="ml-2 text-muted-foreground">{s.note}</span> : null}</span>
              )}
              {editing?.id === s.id ? null : (
                <span className="flex gap-0.5">
                  <Button type="button" size="icon" variant="ghost" className="size-8" aria-label={`${formatMinutes(s.minutes)} kaydını düzelt`} onClick={() => setEditing({ id: s.id, value: String(s.minutes) })}><Pencil className="size-4" /></Button>
                  <Button type="button" size="icon" variant="ghost" className="size-8" aria-label={`${formatMinutes(s.minutes)} kaydını sil`} onClick={() => confirmation.ask({ title: "Çalışma kaydı silinsin mi?", description: `${formatMinutes(s.minutes)} süren toplamından ve sıralamandan düşülecek.`, danger: true, confirmLabel: "Evet, sil", onConfirm: () => remove.mutateAsync(s.id) })}><Trash2 className="size-4" /></Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">Bugün için henüz kayıt yok.</p>
      )}
    </section>
  );
}

const PERIOD_UNIT: Record<Period, string> = { gunluk: "bugün", haftalik: "bu hafta", genel: "toplam" };
const MEDALS = [
  { ring: "ring-gold", bar: "bg-gold", height: "h-28 sm:h-36", label: "1." },
  { ring: "ring-silver", bar: "bg-silver", height: "h-20 sm:h-28", label: "2." },
  { ring: "ring-bronze", bar: "bg-bronze", height: "h-14 sm:h-20", label: "3." },
] as const;

function SampleTag() {
  return <span className="ml-1.5 rounded-full border border-border bg-muted px-1.5 py-0.5 align-middle text-[10px] font-semibold text-muted-foreground">Örnek</span>;
}

/** Gold, silver and bronze steps for the first three. */
export function Podium({ rows, period, meId }: { rows: RankedRow[]; period: Period; meId?: string | undefined }) {
  const order = [rows[1], rows[0], rows[2]];
  if (!rows.length) return null;
  return (
    <ol aria-label="İlk üç" className="grid grid-cols-3 items-end gap-2 sm:gap-4">
      {order.map((row, i) => {
        if (!row) return <li key={i} aria-hidden="true" />;
        const medal = MEDALS[row.rank - 1] ?? MEDALS[2];
        const mine = !!meId && row.user_id === meId;
        return (
          <li key={`${row.user_id ?? row.display_name}`} className="animate-pop flex min-w-0 flex-col items-center text-center" style={{ animationDelay: `${row.rank * 90}ms` }}>
            {row.rank === 1 ? <Crown className="mb-1 size-6 text-gold" aria-hidden="true" /> : null}
            <UserAvatar src={null} name={row.display_name} className={`size-12 text-base ring-4 sm:size-16 sm:text-xl ${medal.ring}`} />
            <p className="mt-2 w-full truncate text-sm font-bold">{row.display_name}{mine ? " (Sen)" : ""}</p>
            {row.is_sample ? <SampleTag /> : null}
            <p className="text-xs tabular-nums text-muted-foreground">{formatMinutes(row.minutes)}</p>
            <div className={`mt-2 flex w-full items-start justify-center rounded-t-2xl pt-2 text-lg font-extrabold text-navy ${medal.bar} ${medal.height}`}>{medal.label}</div>
          </li>
        );
      })}
      <li className="sr-only">Süreler: {PERIOD_UNIT[period]}</li>
    </ol>
  );
}

/** Everyone after the podium, with the signed-in student's row highlighted. */
export function RankList({ rows, period, meId }: { rows: RankedRow[]; period: Period; meId?: string | undefined }) {
  if (!rows.length) return null;
  return (
    <ol className="space-y-2">
      {rows.map((row) => {
        const mine = !!meId && row.user_id === meId;
        return (
          <li key={`${row.rank}-${row.user_id ?? row.display_name}`} aria-current={mine ? "true" : undefined} className={`grid grid-cols-[2rem_auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border px-3 py-2.5 ${mine ? "border-primary bg-accent" : "border-border bg-card"}`}>
            <span className="text-center text-sm font-extrabold tabular-nums text-muted-foreground">{row.rank}</span>
            <UserAvatar src={null} name={row.display_name} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{row.display_name}{mine ? <span className="ml-1.5 rounded-full bg-primary px-1.5 py-0.5 align-middle text-[10px] font-bold text-primary-foreground">Sen</span> : null}{row.is_sample ? <SampleTag /> : null}</span>
              <span className="block truncate text-xs tabular-nums text-muted-foreground">Bugün {formatMinutes(row.today_minutes)} · Hafta {formatMinutes(row.week_minutes)} · Toplam {formatMinutes(row.total_minutes)}</span>
            </span>
            <span className="whitespace-nowrap text-sm font-extrabold tabular-nums">{formatMinutes(row.minutes)}</span>
          </li>
        );
      })}
    </ol>
  );
}
