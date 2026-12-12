import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, CheckCircle2, CreditCard, Flame, LogOut, Pencil, Timer, Trophy } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { fetchFocusSessions, fetchSolvedCount, fetchStudySessions } from "@/lib/data";
import { packageName, PACKAGE_PRICE_TL, PAYMENT_METHODS } from "@/lib/constants";
import { formatMinutes, istanbulDate, streak, totalMinutes } from "@/lib/study";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CountUp, StatCard } from "@/components/charts";
import { LoadingState, UserAvatar } from "@/components/common";
import { useConfirmation } from "@/components/confirmation";
import { PackagePicker } from "@/components/package-picker";
import { CARD } from "@/components/study-panels";

export const Route = createFileRoute("/_authenticated/profil")({
  head: () => ({
    meta: [
      { title: "Profil ve ayarlar – SoruKampüs" },
      { name: "description", content: "Paketini, çalışma hedeflerini ve hesap ayarlarını yönet." },
      { property: "og:title", content: "Profil ve ayarlar – SoruKampüs" },
      { property: "og:description", content: "Paket, hedef ve hesap ayarları." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SettingsPage,
});

function Goals({ userId, daily, weekly }: { userId: string; daily: number; weekly: number }) {
  const qc = useQueryClient();
  const [d, setD] = useState(String(daily));
  const [w, setW] = useState(String(weekly));
  const save = useMutation({
    mutationFn: async (v: { daily: number; weekly: number }) => {
      const { error } = await supabase.from("profiles").update({ daily_goal_minutes: v.daily, weekly_goal_minutes: v.weekly }).eq("id", userId);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => { toast.success("Çalışma hedeflerin güncellendi."); await qc.invalidateQueries({ queryKey: ["profile"] }); },
    onError: (e) => toast.error(e.message),
  });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const dv = Number(d), wv = Number(w);
    if (!(Number.isInteger(dv) && dv >= 10 && dv <= 900)) return void toast.error("Günlük hedef 10 ile 900 dakika arasında olmalı.");
    if (!(Number.isInteger(wv) && wv >= 30 && wv <= 6000)) return void toast.error("Haftalık hedef 30 ile 6000 dakika arasında olmalı.");
    save.mutate({ daily: dv, weekly: wv });
  };
  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 4);
  return (
    <form onSubmit={onSubmit} className={CARD}>
      <h2 className="text-base font-bold tracking-tight">Çalışma hedeflerim</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
        <div className="space-y-1.5"><Label htmlFor="goal-daily">Günlük hedef (dakika)</Label><Input id="goal-daily" value={d} onChange={(e) => setD(digits(e.target.value))} inputMode="numeric" className="text-base" /></div>
        <div className="space-y-1.5"><Label htmlFor="goal-weekly">Haftalık hedef (dakika)</Label><Input id="goal-weekly" value={w} onChange={(e) => setW(digits(e.target.value))} inputMode="numeric" className="text-base" /></div>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? "Kaydediliyor…" : "Hedefleri kaydet"}</Button>
      </div>
    </form>
  );
}

function SettingsPage() {
  const { user, profile, isAdmin, isCoach, signOut } = useAuth();
  const confirmation = useConfirmation();
  const userId = user?.id ?? "";
  const study = useQuery({ queryKey: ["study", userId], queryFn: () => fetchStudySessions(userId), enabled: !!userId });
  const focus = useQuery({ queryKey: ["focus", userId], queryFn: () => fetchFocusSessions(userId), enabled: !!userId });
  const solved = useQuery({ queryKey: ["study", "solved", userId], queryFn: () => fetchSolvedCount(userId), enabled: !!userId });
  if (!user || !profile) return <LoadingState />;
  const sessions = study.data ?? [];
  const name = profile.display_name || profile.username;
  return (
    <div className="space-y-5">
      {confirmation.dialog}
      <section className="bg-hero relative overflow-hidden rounded-3xl px-5 py-6 text-hero-foreground shadow-card sm:px-8 sm:py-8">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
          <UserAvatar src={profile.avatarSrc} name={name} className="size-20 text-2xl ring-4 ring-hero-foreground/30" />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-extrabold tracking-tight">{name}</h1>
            <p className="truncate text-sm text-hero-foreground/80">@{profile.username}</p>
            <p className="truncate text-sm text-hero-foreground/80">{user.email}</p>
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          <div className="rounded-2xl bg-hero-foreground/10 px-3 py-2.5"><dt className="text-xs text-hero-foreground/70">Seçili paket</dt><dd className="truncate font-bold">{packageName(profile.package)}</dd></div>
          <div className="rounded-2xl bg-hero-foreground/10 px-3 py-2.5"><dt className="text-xs text-hero-foreground/70">Kayıt tarihi</dt><dd className="truncate font-bold">{new Date(profile.created_at).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })}</dd></div>
          <div className="col-span-2 rounded-2xl bg-hero-foreground/10 px-3 py-2.5 sm:col-span-1"><dt className="text-xs text-hero-foreground/70">Hesap türü</dt><dd className="truncate font-bold">{isAdmin ? "Yönetici" : isCoach ? "Yetkili koç" : "Öğrenci"}</dd></div>
        </dl>
      </section>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Timer} label="Toplam çalışma" value={<CountUp value={totalMinutes(sessions)} format={formatMinutes} />} />
        <StatCard icon={Flame} label="Çalışma serisi" value={<><CountUp value={streak(sessions, istanbulDate())} /> gün</>} tone="gold" />
        <StatCard icon={CheckCircle2} label="Çözdüğün soru" value={<CountUp value={solved.data ?? 0} />} tone="success" />
        <StatCard icon={Trophy} label="Odak oturumu" value={<CountUp value={focus.data?.length ?? 0} />} tone="violet" />
      </dl>

      <Goals key={`${profile.daily_goal_minutes}-${profile.weekly_goal_minutes}`} userId={user.id} daily={profile.daily_goal_minutes} weekly={profile.weekly_goal_minutes} />

      <section>
        <h2 className="text-lg font-bold tracking-tight">Paketim</h2>
        <p className="mb-5 mt-1 text-sm text-muted-foreground">Bütün paketler ücretsiz; istediğin zaman değiştirebilirsin. Paket, menünde hangi bölümlerin görüneceğini belirler.</p>
        <PackagePicker userId={user.id} current={profile.package} />
      </section>

      <section className={CARD} aria-labelledby="payment-methods">
        <h2 id="payment-methods" className="flex items-center gap-2 text-base font-bold tracking-tight"><CreditCard className="size-5 text-primary" /> Ödeme Yöntemleri</h2>
        <p className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border px-3 py-2.5 text-sm">
          <span className="min-w-0 truncate">Paketin: <strong>{packageName(profile.package)}</strong></span>
          <strong className="tabular-nums text-primary">{PACKAGE_PRICE_TL} TL / ay</strong>
        </p>
        <ul className="mt-2 space-y-2">
          {PAYMENT_METHODS.map((m) => (
            <li key={m} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border px-3 py-2.5 text-sm">
              <span className="min-w-0 truncate font-semibold">{m}</span>
              <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">Henüz açık değil</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Şu an bütün paketler {PACKAGE_PRICE_TL} TL: hiçbir ücret alınmıyor ve kart bilgisi istenmiyor. Fiyatlar belirlendiğinde ödeme buradan yapılacak.</p>
      </section>

      <section className={CARD}>
        <h2 className="text-base font-bold tracking-tight">Hesap ayarları</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link to="/u/$username" params={{ username: profile.username }}><Pencil className="size-4" /> Profil bilgilerini düzenle</Link></Button>
          <Button asChild variant="outline"><Link to="/arsiv"><Archive className="size-4" /> Arşiv ve yedekleme</Link></Button>
          <Button variant="destructive" onClick={() => confirmation.ask({ title: "Çıkış yapmak istiyor musun?", description: "Bu cihazdaki oturumun kapatılacak. Verilerin hesabında kalır.", confirmLabel: "Evet, çıkış yap", onConfirm: () => signOut() })}><LogOut className="size-4" /> Güvenli çıkış</Button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Fotoğrafını, adını, kullanıcı adını ve hakkında yazını “Profil bilgilerini düzenle” ile değiştirebilirsin.</p>
      </section>
    </div>
  );
}
