import { useEffect, useState, type FormEvent } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, CheckCircle2, Copy, Instagram, MessageCircle, QrCode, Send, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { captureVisit, takeInvite, takeReturnTo, takeSource } from "@/lib/acquisition";
import { EXAMS, subjectLabel, type Exam } from "@/lib/constants";
import { fetchDailyQuestion, fetchInviteStats, fetchProgress, solveDailyQuestion, type ProfileItem, type QuestionItem } from "@/lib/data";
import { instagramEmbedUrl, inviteUrl, shortUrl } from "@/lib/growth";
import { POINTS } from "@/lib/progress";
import { buildQrFile, buildQuestionCard } from "@/lib/share-card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "./common";
import { ExportButton } from "./export-button";
import { askToJoin } from "./join-dialog";
import { showPoints } from "./points-float";
import { progressKey } from "./progress-panels";
import { YoutubePlayer } from "./solution-video";

const CARD = "min-w-0 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5";
const LABEL = "text-xs font-medium uppercase tracking-wider text-muted-foreground";

async function copyText(text: string, done: string) {
  try { await navigator.clipboard.writeText(text); toast.success(done); } catch { toast.message(text); }
}

async function shareLink(title: string, url: string) {
  if (navigator.share) {
    try { await navigator.share({ title, url }); } catch { /* closed by the user */ }
    return;
  }
  await copyText(url, "Bağlantı kopyalandı.");
}

/** Mounted once: remembers the visit's source and invite, and after sign-in records them and returns to the page the visitor was on. */
export function GrowthEffects() {
  const { user } = useAuth();
  const router = useRouter();
  const userId = user?.id;
  useEffect(() => captureVisit(window.location.pathname, window.location.search), []);
  useEffect(() => {
    if (!userId) return;
    const source = takeSource();
    // The request is only sent once it is awaited or chained.
    if (source) void supabase.rpc("record_signup_source", { _source: source.source, _campaign: source.campaign }).then(() => undefined);
    const invite = takeInvite();
    if (invite) {
      void supabase.rpc("claim_invite", { _code: invite }).then(({ data }) => {
        if (data) toast.success("Davet kaydedildi. İlk sorunu çözünce ikiniz de 25 puan kazanırsınız.");
      });
    }
    const back = takeReturnTo();
    if (back && back !== `${window.location.pathname}${window.location.search}${window.location.hash}`) router.history.push(back);
  }, [userId, router]);
  return null;
}

const GOALS = [10, 20, 40, 60] as const;

/** Three short steps after the first sign-in: exam, target and daily question goal. Shown once; can be skipped. */
export function Onboarding({ profile }: { profile: ProfileItem }) {
  const qc = useQueryClient();
  const [step, setStep] = useState(0);
  const [exam, setExam] = useState<Exam | null>(null);
  const [program, setProgram] = useState("");
  const [goal, setGoal] = useState("20");
  const save = useMutation({
    mutationFn: async (skip: boolean) => {
      const value = Number(goal);
      if (!skip && (!Number.isInteger(value) || value < 1 || value > 200)) throw new Error("Günlük hedefi 1 ile 200 soru arasında yaz.");
      const fields = skip ? {} : { target_exam: exam, target_program: program.trim().slice(0, 120) || null, daily_goal_questions: value };
      const { error } = await supabase.from("profiles").update({ ...fields, onboarded_at: new Date().toISOString() }).eq("id", profile.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async (_d, skip) => {
      if (!skip) toast.success("Hazırsın. Ana sayfan sana göre ayarlandı.");
      await Promise.all([qc.invalidateQueries({ queryKey: ["profile"] }), qc.invalidateQueries({ queryKey: ["study"] })]);
    },
    onError: (e) => toast.error(e.message),
  });
  const next = (e: FormEvent) => {
    e.preventDefault();
    if (step < 2) setStep(step + 1);
    else save.mutate(false);
  };
  const pick = (active: boolean) => `min-h-12 rounded-xl border px-4 text-base font-semibold transition-colors ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/50"}`;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="onboarding-title" className="fixed inset-0 z-[60] overflow-y-auto bg-background">
      <form onSubmit={next} className="mx-auto flex min-h-full w-full max-w-md flex-col px-5 py-8">
        <Logo variant="horizontal" className="w-40" />
        <p className={`${LABEL} mt-8`}>Adım {step + 1} / 3</p>
        <div role="progressbar" aria-label="Karşılama adımı" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1} className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${((step + 1) / 3) * 100}%` }} /></div>
        {step === 0 ? (
          <fieldset className="mt-6">
            <legend id="onboarding-title" className="text-2xl font-bold tracking-tight">Hangi sınava hazırlanıyorsun?</legend>
            <div className="mt-5 grid gap-2">
              {EXAMS.map((x) => <button key={x} type="button" aria-pressed={exam === x} className={pick(exam === x)} onClick={() => setExam(x)}>{x}</button>)}
            </div>
          </fieldset>
        ) : step === 1 ? (
          <div className="mt-6">
            <h1 id="onboarding-title" className="text-2xl font-bold tracking-tight">Hedefin ne?</h1>
            <p className="mt-1 text-sm text-muted-foreground">Hedeflediğin alanı ya da bölümü yaz. İstersen boş bırakıp sonra ekleyebilirsin.</p>
            <Label htmlFor="onb-program" className="mt-5 block">Hedef alan / bölüm</Label>
            <Input id="onb-program" autoFocus value={program} onChange={(e) => setProgram(e.target.value)} maxLength={120} placeholder="Örn. Sayısal · Tıp" className="mt-1.5 text-base" />
          </div>
        ) : (
          <fieldset className="mt-6">
            <legend id="onboarding-title" className="text-2xl font-bold tracking-tight">Günde kaç soru çözeceksin?</legend>
            <p className="mt-1 text-sm text-muted-foreground">Hedefini tamamladığın her gün serin bir artar. Sonra değiştirebilirsin.</p>
            <div className="mt-5 grid grid-cols-4 gap-2">
              {GOALS.map((n) => <button key={n} type="button" aria-pressed={goal === String(n)} className={pick(goal === String(n))} onClick={() => setGoal(String(n))}>{n}</button>)}
            </div>
            <Label htmlFor="onb-goal" className="mt-4 block">Ya da kendin yaz</Label>
            <Input id="onb-goal" value={goal} onChange={(e) => setGoal(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" className="mt-1.5 text-base" />
          </fieldset>
        )}
        <div className="mt-8 grid grid-cols-[auto_minmax(0,1fr)] gap-2">
          {step > 0 ? <Button type="button" variant="outline" onClick={() => setStep(step - 1)}>Geri</Button> : <span />}
          <Button type="submit" disabled={save.isPending || (step === 0 && !exam)}>{step < 2 ? "Devam et" : save.isPending ? "Kaydediliyor…" : "Başla"}</Button>
        </div>
        <button type="button" className="mx-auto mt-5 min-h-11 text-sm text-muted-foreground underline-offset-2 hover:underline" disabled={save.isPending} onClick={() => save.mutate(true)}>Şimdilik atla</button>
      </form>
    </div>
  );
}

/** One question a day, the same for everyone; changes at midnight in Turkey. */
export function DailyQuestionCard() {
  const { user, profile } = useAuth();
  const qc = useQueryClient();
  const userId = user?.id ?? "";
  const daily = useQuery({ queryKey: ["questions", "daily"], queryFn: fetchDailyQuestion, staleTime: 5 * 60_000 });
  const progress = useQuery({ queryKey: progressKey(userId), queryFn: fetchProgress, enabled: !!userId });
  const solve = useMutation({
    mutationFn: solveDailyQuestion,
    onSuccess: (next) => {
      qc.setQueryData(progressKey(userId), next);
      showPoints(POINTS.daily + POINTS.solved);
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (e) => toast.error(e.message),
  });
  if (daily.isPending) return <div role="status" className="skeleton h-40 rounded-2xl"><span className="sr-only">Günün sorusu yükleniyor…</span></div>;
  const q = daily.data;
  if (daily.isError || !q) return null;
  const done = !!user && (progress.data?.dailyDone ?? false);
  const cover = q.images[0]?.url;
  const link = `${window.location.origin}/soru/${q.id}${profile?.invite_code ? `?davet=${profile.invite_code}` : ""}`;
  return (
    <section aria-labelledby="daily-question" className={`${CARD} ${done ? "border-success/60 bg-success/10" : ""}`}>
      <h2 id="daily-question" className={`${LABEL} flex items-center gap-1.5`}><CalendarCheck className="size-4 text-primary" aria-hidden="true" /> Günün sorusu</h2>
      <Link to="/soru/$id" params={{ id: q.id }} className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
        {cover ? <img src={cover} alt="" loading="lazy" className="size-20 rounded-xl border border-border bg-muted object-cover" /> : <span className="size-20 rounded-xl bg-muted" />}
        <span className="min-w-0">
          <span className="block text-xs text-muted-foreground">{q.exam_type} · {subjectLabel(q.subject)}{q.topic ? ` · ${q.topic.name}` : ""}</span>
          <span className="mt-0.5 line-clamp-2 text-base font-bold leading-snug">{q.title}</span>
        </span>
      </Link>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:flex">
        {done ? (
          <>
            <p className="col-span-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-success sm:mr-2"><CheckCircle2 className="size-4" aria-hidden="true" /> Bugünün sorusunu çözdün.</p>
            <Button type="button" className="col-span-2" onClick={() => void shareLink(`Günün sorusu: ${q.title}`, link)}><Send className="size-4" /> Arkadaşına gönder</Button>
          </>
        ) : (
          <>
            <Button asChild variant="outline"><Link to="/soru/$id" params={{ id: q.id }}>Soruyu aç</Link></Button>
            <Button type="button" disabled={solve.isPending || (!!user && progress.isPending)} onClick={() => (user ? solve.mutate() : askToJoin("Günün sorusunu çözdüm demek"))}>Çözdüm</Button>
          </>
        )}
      </div>
      {!done ? <p className="mt-2 text-xs text-muted-foreground">Çözünce günlük hedefine 1 soru ve {POINTS.daily} ek puan yazılır. Yeni soru gece yarısı gelir.</p> : null}
    </section>
  );
}

/** Personal invite link and how many friends joined with it. */
export function InviteCard({ profile }: { profile: ProfileItem }) {
  const stats = useQuery({ queryKey: ["profile", "invites", profile.id], queryFn: () => fetchInviteStats(profile.id) });
  if (!profile.invite_code) return null;
  const link = inviteUrl(window.location.origin, profile.invite_code);
  return (
    <section aria-labelledby="invite" className={CARD}>
      <h2 id="invite" className="flex items-center gap-2 text-base font-bold tracking-tight"><UserPlus className="size-4 text-primary" aria-hidden="true" /> Arkadaşını davet et</h2>
      <p className="mt-1 text-sm text-muted-foreground">Linkinle kayıt olan arkadaşın ilk sorusunu çözünce ikiniz de {POINTS.invite} puan ve “Davet” rozeti kazanırsınız.</p>
      <p className="mt-3 truncate rounded-lg border border-border bg-background px-3 py-2.5 text-sm font-medium">{link}</p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:flex">
        <Button type="button" onClick={() => void shareLink("Rotanet’e katıl", link)}><Send className="size-4" /> Davet gönder</Button>
        <Button type="button" variant="outline" onClick={() => void copyText(link, "Davet linki kopyalandı.")}><Copy className="size-4" /> Linki kopyala</Button>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">{stats.data ? <>Linkinle <strong className="text-foreground">{stats.data.joined}</strong> kişi katıldı, <strong className="text-foreground">{stats.data.rewarded}</strong> davet puan kazandırdı.</> : "Davetlerin burada görünür."}</p>
    </section>
  );
}

/** The video a question came from, with the way into the discussion right under it. */
export function QuestionVideo({ q }: { q: QuestionItem }) {
  const [open, setOpen] = useState(false);
  if (!q.youtube_id && !q.instagram_url) return null;
  return (
    <section aria-labelledby="question-video" className="mt-5">
      <h2 id="question-video" className="text-lg font-bold">Sorunun videosu</h2>
      <div className="mt-3">
        {q.youtube_id ? <YoutubePlayer id={q.youtube_id} title={q.title} /> : null}
        {q.instagram_url ? (
          open ? (
            <iframe src={instagramEmbedUrl(q.instagram_url)} title={`${q.title} – Instagram videosu`} loading="lazy" allowFullScreen className="mx-auto h-[36rem] w-full max-w-sm rounded-2xl border border-border bg-card" />
          ) : (
            <div className="grid gap-2 rounded-2xl border border-border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
              <p className="flex items-center gap-2 text-sm font-semibold"><Instagram className="size-4" aria-hidden="true" /> Bu sorunun Instagram videosu var.</p>
              <Button type="button" onClick={() => setOpen(true)}>Videoyu burada aç</Button>
              <Button asChild variant="outline"><a href={q.instagram_url} target="_blank" rel="noopener noreferrer">Instagram’da izle</a></Button>
            </div>
          )
        ) : null}
      </div>
      <a href="#yorumlar" className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-2xl border border-primary/40 bg-accent/60 p-4 transition-colors hover:bg-accent">
        <MessageCircle className="size-5 text-primary" aria-hidden="true" />
        <span className="min-w-0"><strong className="block text-sm">Çözümü tartış</strong><span className="block text-sm text-muted-foreground">Videoda takıldığın yeri yaz; {q.comment_count ? `${q.comment_count} yorum var.` : "ilk yorumu sen yaz."}</span></span>
      </a>
    </section>
  );
}

/** QR code, short link and story cards of a question, for video screens and stories. */
export function QuestionShareTools({ q, slug }: { q: QuestionItem; slug: string }) {
  const [qr, setQr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const url = q.short_code ? shortUrl(window.location.origin, q.short_code) : `${window.location.origin}/soru/${q.id}`;
  useEffect(() => {
    if (!open) return;
    let live = true;
    void import("qrcode").then((m) => m.default.toDataURL(url, { width: 480, margin: 1 })).then((data) => { if (live) setQr(data); });
    return () => { live = false; };
  }, [open, url]);
  const card = (kind: "soru" | "cozum") => () => buildQuestionCard({ kind, title: q.title, label: `${q.exam_type} · ${subjectLabel(q.subject)}`, imageUrl: q.images[0]?.url ?? null, url }, slug);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline" size="sm"><QrCode className="size-4" /> QR ve paylaşım kartı</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>QR kod, kısa link ve kartlar</DialogTitle>
          <DialogDescription>Videonun ekranına QR kodu ya da kısa linki koy; hikâyende kartı paylaş.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
          {qr ? <img src={qr} alt={`${q.title} sorusunun QR kodu`} width={176} height={176} className="mx-auto size-44 rounded-xl border border-border bg-white p-1" /> : <div role="status" className="skeleton mx-auto size-44 rounded-xl"><span className="sr-only">QR kod hazırlanıyor…</span></div>}
          <div className="min-w-0 space-y-2">
            <p className={LABEL}>Kısa link</p>
            <p data-testid="short-link" className="truncate rounded-lg border border-border bg-background px-3 py-2.5 text-sm font-semibold">{url}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void copyText(url, "Kısa link kopyalandı.")}><Copy className="size-4" /> Kısa linki kopyala</Button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          <ExportButton label="QR kodu indir" build={() => buildQrFile(url, slug)} />
          <ExportButton label="Soru kartı (hikâye)" build={card("soru")} />
          {q.solution_count > 0 ? <ExportButton label="Çözüm kartı (hikâye)" build={card("cozum")} /> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
