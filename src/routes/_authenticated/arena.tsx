import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { fetchArenaSeat, fetchLeaderboard, fetchStudySessions } from "@/lib/data";
import { ARENA_LIMIT, isPeriod, istanbulDate, PERIODS, rankArena, realCount, type Period } from "@/lib/study";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/charts";
import { EmptyState, ErrorState, LoadingState } from "@/components/common";
import { useConfirmation } from "@/components/confirmation";
import { ArenaGroups } from "@/components/arena-groups";
import { Pomodoro } from "@/components/pomodoro";
import { CARD, Podium, RankList, StudyLogger, useStudyRefresh } from "@/components/study-panels";

export const Route = createFileRoute("/_authenticated/arena")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { donem?: Period } => (isPeriod(s["donem"]) && s["donem"] !== "gunluk" ? { donem: s["donem"] } : {}),
  head: () => ({
    meta: [
      { title: "Çalışma Arenası – Bugün kim daha çok çalıştı? | Rotanet" },
      { name: "description", content: "Çalışma süreni ekle, günlük, haftalık ve genel sıralamada yerini gör." },
      { property: "og:title", content: "Çalışma Arenası – Rotanet" },
      { property: "og:description", content: "Günlük, haftalık ve genel çalışma sıralaması." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ArenaPage,
});

function ArenaPage() {
  const { donem } = Route.useSearch();
  const period: Period = donem ?? "gunluk";
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const refresh = useStudyRefresh();
  const confirmation = useConfirmation();
  const [samples, setSamples] = useState<boolean | null>(null);
  const today = istanbulDate();

  // The ranking refreshes by itself every 20 seconds and after every change.
  const board = useQuery({ queryKey: ["arena", "board"], queryFn: fetchLeaderboard, enabled: !!userId, refetchInterval: 20_000 });
  const seat = useQuery({ queryKey: ["arena", "seat", userId], queryFn: () => fetchArenaSeat(userId), enabled: !!userId });
  const sessions = useQuery({ queryKey: ["study", userId], queryFn: () => fetchStudySessions(userId), enabled: !!userId });

  const join = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("arena_participants").insert({ user_id: userId });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => { toast.success("Arenaya katıldın. Bol çalışmalar!"); await refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const leave = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("arena_participants").delete().eq("user_id", userId);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => { toast.success("Arenadan ayrıldın."); await refresh(); },
  });

  if (!user || board.isPending || seat.isPending) return <LoadingState />;
  if (board.isError || seat.isError) return <ErrorState message={(board.error ?? seat.error)?.message ?? "Sıralama yüklenemedi."} onRetry={() => { void board.refetch(); void seat.refetch(); }} />;

  const real = realCount(board.data);
  // Sample rows show by default only while the arena is nearly empty; they are always labelled.
  const withSamples = samples ?? real < 3;
  const ranked = rankArena(board.data, period, withSamples);
  const me = ranked.find((r) => r.user_id === user.id);
  const full = real >= ARENA_LIMIT;

  return (
    <div className="space-y-5">
      {confirmation.dialog}
      <PageHeader
        icon={Trophy}
        title="Çalışma Arenası"
        subtitle="Bugün kim daha çok çalıştı?"
        action={
          seat.data ? (
            <Button variant="secondary" onClick={() => confirmation.ask({ title: "Arenadan ayrılmak istiyor musun?", description: "Sıralamada görünmezsin. Çalışma kayıtların silinmez; istediğinde yeniden katılabilirsin.", confirmLabel: "Evet, ayrıl", danger: true, onConfirm: () => leave.mutateAsync() })}>Arenadan ayrıl</Button>
          ) : (
            <Button variant="secondary" disabled={join.isPending || full} onClick={() => join.mutate()}>{full ? "Arena dolu" : join.isPending ? "Katılıyorsun…" : "Arenaya katıl"}</Button>
          )
        }
      />

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Users className="size-4 shrink-0" /><span><strong className="text-foreground">{real}/{ARENA_LIMIT}</strong> öğrenci arenada{me ? <> · Senin sıran: <strong className="text-foreground">{me.rank}.</strong></> : seat.data ? "" : " · Sıralamaya girmek için arenaya katıl; adın diğer öğrencilere görünür."}</span></p>
        <label className="flex items-center gap-2 text-sm"><Switch checked={withSamples} onCheckedChange={setSamples} aria-label="Örnek veriyi göster" /> Örnek veriyi göster</label>
      </div>

      <Pomodoro userId={user.id} />
      <StudyLogger today={today} sessions={sessions.data ?? []} />

      <nav aria-label="Dönem" className="grid max-w-md grid-cols-3 gap-1 rounded-2xl bg-muted p-1">
        {PERIODS.map((p) => (
          <Link key={p.key} to="/arena" search={p.key === "gunluk" ? {} : { donem: p.key }} resetScroll={false} aria-current={p.key === period ? "page" : undefined} className={`rounded-xl py-2 text-center text-sm font-semibold transition-colors ${p.key === period ? "bg-card text-primary shadow-card" : "text-muted-foreground hover:text-foreground"}`}>{p.label}</Link>
        ))}
      </nav>

      {ranked.length === 0 ? (
        <EmptyState icon={Trophy} title="Arenada henüz kimse yok" text="İlk katılan sen ol ve çalışma süreni ekle." />
      ) : (
        <>
          <section className={`${CARD} bg-linear-to-b from-accent/70 to-card`}>
            <Podium rows={ranked.slice(0, 3)} period={period} meId={user.id} />
          </section>
          <RankList rows={ranked.slice(3)} period={period} meId={user.id} />
          {period === "haftalik" ? <p className="text-center text-xs text-muted-foreground">Haftalık lig her pazartesi sıfırdan başlar; haftayı ilk üçte bitiren en az üç kişilik ligde “Arena ilk 3” rozetini alır.</p> : null}
          {withSamples ? <p className="text-center text-xs text-muted-foreground">“Örnek” etiketli satırlar gerçek öğrenci değildir; ekranın dolu halini göstermek için hazırlanmış 50 kişilik deneme verisidir.</p> : null}
        </>
      )}

      <ArenaGroups userId={user.id} />
    </div>
  );
}
