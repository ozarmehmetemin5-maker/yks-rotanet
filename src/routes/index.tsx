import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { Atom, Calculator, CheckCircle2, FlaskConical, ImagePlus, Leaf, Search, Triangle, Users, type LucideIcon } from "lucide-react";
import { fetchProfiles, fetchQuestions, type SortKey } from "@/lib/data";
import { EXAMS, examName, isExam, SUBJECTS, type Exam } from "@/lib/constants";
import { useAuth } from "@/hooks/use-auth";
import { useReactions, useToggleFollow } from "@/hooks/use-reactions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, LoadingState, UserAvatar } from "@/components/common";
import type { ProfileItem } from "@/lib/data";
import { QuestionGrid, QuestionGridSkeleton } from "@/components/question-card";
import { HomeDashboard, QuickAccess } from "@/components/home-dashboard";
import { DailyQuestionCard } from "@/components/growth";
import { BadgeCelebration, CountdownCard, LevelCard, TodayGoalCard, TodaySkeleton, useProgress, WeeklySummaryCard } from "@/components/progress-panels";

// The home route ships no og:image, so serve-time hosting can inject the project's social preview.
export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  validateSearch: (s: Record<string, unknown>): { sinav?: Exam } => {
    const v = s["sinav"];
    return isExam(v) ? { sinav: v } : {};
  },
  head: () => ({
    meta: [
      { title: "Rotanet – YKS soru paylaşım ve öğrenci topluluğu" },
      { name: "description", content: "Çöz, paylaş, öğren, geliş. Soru paylaş, Rotanet Sohbet’te tartış, Çalışma Arenası ve deneme takibi ile YKS yolculuğunu yönet." },
      { property: "og:title", content: "Rotanet – YKS soru paylaşım ve öğrenci topluluğu" },
      { property: "og:description", content: "Çöz, paylaş, öğren, geliş. Rotanet ile YKS yolculuğunu birlikte yönet." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});

const SUBJECT_ICONS: Record<string, LucideIcon> = {
  matematik: Calculator,
  fizik: Atom,
  biyoloji: Leaf,
  geometri: Triangle,
  kimya: FlaskConical,
};

function Section({ title, sort, exam, priorityFirst }: { title: string; sort: SortKey; exam: Exam | undefined; priorityFirst?: boolean }) {
  const query = useQuery({
    queryKey: ["questions", "home", sort, exam ?? null],
    queryFn: () => fetchQuestions({ sort, pageSize: 6, ...(exam ? { exam } : {}) }),
  });
  return (
    <section className="mt-10">
      <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <h2 className="truncate text-lg font-bold tracking-tight">{title}</h2>
        <Link to="/kesfet" search={{ sirala: sort, ...(exam ? { sinav: exam } : {}) }} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">
          Tümünü gör
        </Link>
      </div>
      {query.isPending ? (
        <QuestionGridSkeleton />
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState
          icon={ImagePlus}
          title="İlk soruyu paylaş, ilk puanını kazan"
          text="Burada henüz soru yok. Paylaştığın her soru ve eklediğin her çözüm puan kazandırır."
          action={
            <Button asChild>
              <Link to="/paylas">Soru paylaş</Link>
            </Button>
          }
        />
      ) : (
        <QuestionGrid items={query.data.items} priorityFirst={priorityFirst === true} />
      )}
    </section>
  );
}

function SuggestedUsers() {
  const { user } = useAuth();
  const reactions = useReactions();
  const follow = useToggleFollow();
  const query = useQuery({
    queryKey: ["profiles", "suggested", user?.id ?? null],
    queryFn: () => fetchProfiles({ limit: 6, excludeId: user?.id ?? null }),
  });
  return (
    <section className="mt-10">
      <h2 className="mb-3 text-lg font-bold tracking-tight">Önerilen kullanıcılar</h2>
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState icon={Users} title="Henüz önerilecek kullanıcı yok" text="Topluluk büyüdükçe takip edebileceğin kişiler burada görünecek." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {query.data.map((p) => {
            const following = reactions.data?.following.has(p.id) ?? false;
            return (
              <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border bg-card p-3">
                <Link to="/u/$username" params={{ username: p.username }} className="flex min-h-11 min-w-0 items-center gap-3">
                  <UserAvatar src={p.avatarSrc} name={p.display_name || p.username} className="size-11 text-base" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{p.display_name || p.username}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      @{p.username} · {p.follower_count} takipçi
                    </span>
                  </span>
                </Link>
                {user ? (
                  <Button size="sm" variant={following ? "outline" : "default"} disabled={follow.isPending} onClick={() => follow.mutate({ targetId: p.id, active: following })}>
                    {following ? "Takiptesin" : "Takip et"}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Signed-in top of the page: greeting, today's goal, then the countdown and level side by side. */
function useStudentParts(profile: ProfileItem) {
  const data = useProgress(profile.id);
  return {
    top: (
      <div className="space-y-4">
        <div>
          <p className="text-sm text-muted-foreground">{new Date().toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Istanbul" })}</p>
          <h1 className="mt-0.5 truncate text-2xl font-bold tracking-tight sm:text-3xl">Merhaba, {profile.display_name || profile.username}</h1>
          {profile.target_exam || profile.target_program ? <p className="mt-0.5 truncate text-sm text-muted-foreground">Hedefin: {[profile.target_exam, profile.target_program].filter(Boolean).join(" · ")}</p> : null}
        </div>
        <BadgeCelebration userId={profile.id} data={data} />
        {data.ready ? <TodayGoalCard profile={profile} data={data} /> : <TodaySkeleton />}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <CountdownCard />
          <WeeklySummaryCard data={data} name={profile.display_name || profile.username} />
          <div className="sm:col-span-2 lg:col-span-1"><LevelCard data={data} /></div>
        </div>
      </div>
    ),
    bottom: <HomeDashboard profile={profile} data={data} />,
  };
}

function StudentHome({ profile, children, pkg }: { profile: ProfileItem; children: ReactNode; pkg: string | null }) {
  const parts = useStudentParts(profile);
  return (
    <div>
      {parts.top}
      {children}
      <div className="mt-10">{parts.bottom}</div>
      <div className="mt-8"><QuickAccess pkg={pkg} /></div>
    </div>
  );
}

const CAN_DO = [
  "Takıldığın soruyu fotoğrafla paylaş, adım adım çözümünü gör.",
  "Denemelerini kaydet; netinin nasıl değiştiğini grafikle izle.",
  "Çalışma süreni yaz, serini koru, arenada sıralamanı gör.",
];

function VisitorTop() {
  return (
    <div className="space-y-4">
      <section className="bg-hero rounded-3xl px-5 py-8 text-hero-foreground sm:px-10 sm:py-12">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber">YKS öğrenci topluluğu</p>
        <h1 className="mt-3 max-w-2xl text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Hayalindeki Üniversiteye Giden Yol Burada Başlıyor!</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-hero-foreground/80 sm:text-base">Çöz, paylaş, öğren, geliş. Rotanet ile YKS yolculuğunu birlikte yönet.</p>
        <ul className="mt-6 max-w-xl space-y-2.5">
          {CAN_DO.map((text) => (
            <li key={text} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5 text-sm text-hero-foreground/90">
              <CheckCircle2 className="mt-0.5 size-4 text-amber" aria-hidden="true" /> {text}
            </li>
          ))}
        </ul>
        <div className="mt-7 grid gap-2 sm:flex">
          <Link to="/auth" className="inline-flex h-12 items-center justify-center rounded-lg bg-amber px-7 text-base font-bold text-navy transition-transform active:scale-[0.97]">Ücretsiz başla</Link>
          <Link to="/kesfet" className="inline-flex h-12 items-center justify-center rounded-lg border border-hero-foreground/30 px-6 text-sm font-semibold transition-colors hover:bg-hero-foreground/10">Sorulara göz at</Link>
        </div>
      </section>
      <CountdownCard />
    </div>
  );
}

function HomePage() {
  const { sinav } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [term, setTerm] = useState("");
  const { user, profile, loading, isCoach } = useAuth();

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = term.trim();
    void navigate({ to: "/kesfet", search: { ...(q ? { q } : {}), ...(sinav ? { sinav } : {}) } });
  };

  const feed = (
    <>
      <form onSubmit={onSearch} role="search" className="mt-8 grid grid-cols-[minmax(0,1fr)_auto] gap-2 md:hidden">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Soru başlığı ara…" aria-label="Soru başlığı ara" className="h-11 pl-9 text-base" />
        </div>
        <Button type="submit" variant="secondary">Ara</Button>
      </form>

      <div className="mt-6 md:mt-8"><DailyQuestionCard /></div>

      <section className="mt-6 md:mt-8" aria-label="Sınav türü">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
          {EXAMS.map((exam) => {
            const active = sinav === exam;
            return (
              <Link
                key={exam}
                to="/"
                search={active ? {} : { sinav: exam }}
                resetScroll={false}
                aria-pressed={active}
                title={examName(exam)}
                className={`flex min-h-11 flex-col items-center justify-center rounded-lg px-2 py-1.5 text-center transition-colors ${active ? "bg-card text-foreground shadow-card" : "text-muted-foreground hover:text-foreground"}`}
              >
                <span className="text-sm font-bold">{exam}</span>
                <span className="hidden truncate text-[11px] sm:block">{examName(exam)}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="mt-3" aria-label="Dersler">
        <h2 className="sr-only">{sinav ? `${sinav} dersleri` : "Dersler"}</h2>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {SUBJECTS.map((s) => {
            const Icon = SUBJECT_ICONS[s.key] ?? Calculator;
            return (
              <Link
                key={s.key}
                to="/kesfet"
                search={{ ders: s.key, ...(sinav ? { sinav } : {}) }}
                className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-semibold transition-colors hover:border-primary/60"
              >
                <Icon className="size-4 text-primary" aria-hidden="true" /> {s.label}
              </Link>
            );
          })}
        </div>
      </section>

      {user && isExam(profile?.target_exam) && !sinav ? <Section title={`Senin için: ${profile.target_exam} soruları`} sort="yeni" exam={profile.target_exam} /> : null}
      <Section title={user ? "Yeni paylaşılan sorular" : "Örnek sorular"} sort="yeni" exam={sinav} priorityFirst />
      <Section title="Popüler sorular" sort="begeni" exam={sinav} />
      <Section title="En çok kaydedilen sorular" sort="kayit" exam={sinav} />
      <SuggestedUsers />
    </>
  );

  if (loading || (user && !profile)) return <div><TodaySkeleton />{feed}</div>;
  if (profile) return <StudentHome profile={profile} pkg={isCoach ? null : profile.package}>{feed}</StudentHome>;
  return (
    <div>
      <VisitorTop />
      {feed}
      <div className="mt-10"><QuickAccess pkg={null} /></div>
    </div>
  );
}
