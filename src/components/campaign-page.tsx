import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { fetchQuestions } from "@/lib/data";
import { DailyQuestionCard } from "./growth";
import { QuestionGrid, QuestionGridSkeleton } from "./question-card";

const COPY = {
  youtube: { from: "YouTube’dan hoş geldin", text: "Videoda gördüğün soruların tamamı, adım adım çözümleri ve tartışmaları burada." },
  instagram: { from: "Instagram’dan hoş geldin", text: "Hikâyede gördüğün soruların tamamı, adım adım çözümleri ve tartışmaları burada." },
} as const;
const POINTS = ["Soruları ve çözümleri üye olmadan gör.", "Takıldığın yeri yorumlarda sor, çözümü tartış.", "Günlük hedefini tut, serini ve puanını büyüt."];

/** Landing page for visitors arriving from a video or a story. */
export function CampaignPage({ source }: { source: keyof typeof COPY }) {
  const { user } = useAuth();
  // "This week": the most liked questions of the last seven days; when the week is empty, the most liked overall.
  const featured = useQuery({
    queryKey: ["questions", "campaign"],
    queryFn: async () => {
      const week = await fetchQuestions({ sort: "begeni", pageSize: 6, since: new Date(Date.now() - 7 * 86_400_000).toISOString() });
      return week.items.length ? { items: week.items, week: true } : { items: (await fetchQuestions({ sort: "begeni", pageSize: 6 })).items, week: false };
    },
  });
  const copy = COPY[source];
  return (
    <div className="space-y-6">
      <section className="bg-hero rounded-3xl px-5 py-8 text-hero-foreground sm:px-10 sm:py-12">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber">{copy.from}</p>
        <h1 className="mt-3 max-w-2xl text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Videodaki soruyu burada çöz, takıldığın yeri sor.</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-hero-foreground/80 sm:text-base">{copy.text}</p>
        <ul className="mt-6 max-w-xl space-y-2.5">
          {POINTS.map((text) => <li key={text} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5 text-sm text-hero-foreground/90"><CheckCircle2 className="mt-0.5 size-4 text-amber" aria-hidden="true" /> {text}</li>)}
        </ul>
        <div className="mt-7 grid gap-2 sm:flex">
          {user ? <Link to="/" className="inline-flex h-12 items-center justify-center rounded-lg bg-amber px-7 text-base font-bold text-navy transition-transform active:scale-[0.97]">Ana sayfama git</Link> : <Link to="/auth" className="inline-flex h-12 items-center justify-center rounded-lg bg-amber px-7 text-base font-bold text-navy transition-transform active:scale-[0.97]">Ücretsiz başla</Link>}
          <Link to="/kesfet" className="inline-flex h-12 items-center justify-center rounded-lg border border-hero-foreground/30 px-6 text-sm font-semibold transition-colors hover:bg-hero-foreground/10">Sorulara göz at</Link>
        </div>
      </section>
      <DailyQuestionCard />
      <section aria-labelledby="featured">
        <h2 id="featured" className="text-xl font-bold tracking-tight">{featured.data && !featured.data.week ? "Öne çıkan sorular" : "Bu hafta öne çıkan sorular"}</h2>
        <div className="mt-4">
          {featured.isPending ? <QuestionGridSkeleton count={3} /> : featured.isError ? <p className="text-sm text-destructive">{featured.error.message}</p> : featured.data.items.length ? <QuestionGrid items={featured.data.items} /> : <p className="text-sm text-muted-foreground">İlk soruyu paylaş, ilk puanını kazan.</p>}
        </div>
      </section>
    </div>
  );
}
