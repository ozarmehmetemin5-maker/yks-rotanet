import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ArrowRight, Atom, Calculator, FlaskConical, ImagePlus, Leaf, Plus, Search, Shapes, Triangle, Users, type LucideIcon, ClipboardList } from "lucide-react";
import { fetchProfiles, fetchQuestions, type SortKey } from "@/lib/data";
import { EXAMS, examName, isExam, SUBJECTS, type Exam } from "@/lib/constants";
import { useAuth } from "@/hooks/use-auth";
import { useReactions, useToggleFollow } from "@/hooks/use-reactions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, LoadingState, UserAvatar } from "@/components/common";
import { QuestionGrid } from "@/components/question-card";

// The home route ships no og:image, so serve-time hosting can inject the project's social preview.
export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { sinav?: Exam } => {
    const v = s["sinav"];
    return isExam(v) ? { sinav: v } : {};
  },
  head: () => ({
    meta: [
      { title: "SoruKampüs – YKS Soru Paylaşım Platformu" },
      { name: "description", content: "TYT ve AYT sorularını fotoğrafla paylaş, çözüm ekle, başkalarının sorularını keşfet ve kendi soru arşivini oluştur." },
      { property: "og:title", content: "SoruKampüs – YKS Soru Paylaşım Platformu" },
      { property: "og:description", content: "TYT ve AYT sorularını fotoğrafla paylaş, çözüm ekle, keşfet ve arşivle." },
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
        <h2 className="truncate text-xl font-bold tracking-tight">{title}</h2>
        <Link to="/kesfet" search={{ sirala: sort, ...(exam ? { sinav: exam } : {}) }} className="text-sm font-medium text-primary hover:underline">
          Tümünü gör
        </Link>
      </div>
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState
          icon={ImagePlus}
          title="Henüz soru yok"
          text="Burada görünecek ilk soruyu sen paylaşabilirsin."
          action={
            <Button asChild size="sm">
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
      <h2 className="mb-3 text-xl font-bold tracking-tight">Önerilen kullanıcılar</h2>
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState icon={Users} title="Henüz önerilecek kullanıcı yok" text="Topluluk büyüdükçe burada takip edebileceğin kişiler görünecek." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {query.data.map((p) => {
            const following = reactions.data?.following.has(p.id) ?? false;
            return (
              <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border bg-card p-3">
                <Link to="/u/$username" params={{ username: p.username }} className="flex min-w-0 items-center gap-3">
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

function HomePage() {
  const { sinav } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [term, setTerm] = useState("");

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = term.trim();
    void navigate({ to: "/kesfet", search: { ...(q ? { q } : {}), ...(sinav ? { sinav } : {}) } });
  };

  return (
    <div>
      <section className="campus-hero bg-hero overflow-hidden rounded-3xl border border-border px-6 py-10 text-foreground sm:px-12 sm:py-16">
        <p className="inline-flex rounded-full border border-primary/15 bg-card/70 px-3 py-1.5 text-xs font-semibold uppercase tracking-widest text-primary">YKS soru paylaşım topluluğu</p>
        <h1 className="mt-5 max-w-2xl text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">Takıldığın soruyu paylaş, çözümünü birlikte bulalım.</h1>
        <p className="mt-5 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">TYT ve AYT sorularının fotoğrafını yükle, çözüm ekle, beğendiklerini kendi arşivine kaydet.</p>
        <form onSubmit={onSearch} role="search" className="mt-8 grid max-w-xl grid-cols-[minmax(0,1fr)_auto] gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Soru başlığı ara…" aria-label="Soru başlığı ara" className="h-11 rounded-full border-transparent bg-background pl-9 text-foreground" />
          </div>
          <Button type="submit" variant="secondary" className="h-11 rounded-full px-5">
            Ara
          </Button>
        </form>
        <Button asChild className="mt-4 rounded-full px-5">
          <Link to="/paylas">
            <Plus className="size-4" /> Soru paylaş
          </Link>
        </Button>
      </section>

      <section className="mt-8" aria-label="Sınav türü">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {EXAMS.map((exam) => {
            const active = sinav === exam;
            return (
              <Link
                key={exam}
                to="/"
                search={active ? {} : { sinav: exam }}
                aria-pressed={active}
                className={`rounded-2xl border p-5 shadow-card transition-colors ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/50"}`}
              >
                <span className="block text-2xl font-extrabold tracking-tight">{exam}</span>
                <span className={`mt-1 block text-sm ${active ? "opacity-90" : "text-muted-foreground"}`}>{examName(exam)}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="mt-6" aria-label="Dersler">
        <h2 className="mb-3 text-xl font-bold tracking-tight">{sinav ? `${sinav} dersleri` : "Dersler"}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {SUBJECTS.map((s) => {
            const Icon = SUBJECT_ICONS[s.key] ?? Calculator;
            return (
              <Link
                key={s.key}
                to="/kesfet"
                search={{ ders: s.key, ...(sinav ? { sinav } : {}) }}
                className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-card transition-colors hover:border-primary/50 hover:bg-accent"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0 truncate text-sm font-semibold">{s.label}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <Link to="/atolye" className="mt-6 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-primary/20 bg-accent/60 p-4 shadow-card transition-colors hover:border-primary/50">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Shapes className="size-5" />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-bold tracking-tight">Görsel Atölye</span>
          <span className="block text-sm text-muted-foreground">Kendi denklemini yaz; grafik, türev, integral alanı ve analitik geometriyi keşfet.</span>
        </span>
        <ArrowRight className="size-5 shrink-0 text-primary" />
      </Link>

      <Link to="/deneme" className="mt-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-card transition-colors hover:border-primary/50">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <ClipboardList className="size-5" />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-bold tracking-tight">Deneme Takibi</span>
          <span className="block text-sm text-muted-foreground">15 denemelik tablonu doldur; netini, süreni ve konu hatalarını koçunla takip et.</span>
        </span>
        <ArrowRight className="size-5 shrink-0 text-primary" />
      </Link>

      <Section title="Yeni paylaşılan sorular" sort="yeni" exam={sinav} priorityFirst />
      <Section title="Popüler sorular" sort="begeni" exam={sinav} />
      <Section title="En çok kaydedilen sorular" sort="kayit" exam={sinav} />
      <SuggestedUsers />
    </div>
  );
}
