import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { SearchX } from "lucide-react";
import { fetchQuestions, fetchSubtopics, fetchTopics, PAGE_SIZE, type SortKey } from "@/lib/data";
import { isDifficulty, type Difficulty, EXAMS, isExam, isSubject, SUBJECTS, type Exam, type SubjectKey } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState, ErrorState, Pager } from "@/components/common";
import { QuestionGrid, QuestionGridSkeleton } from "@/components/question-card";
import { DifficultyPicker } from "@/components/difficulty-stars";

type Search = {
  q?: string;
  kullanici?: string;
  sinav?: Exam;
  ders?: SubjectKey;
  konu?: string;
  altkonu?: string;
  zorluk?: Difficulty;
  cozumlu?: boolean;
  resmi?: boolean;
  sirala?: SortKey;
  sayfa?: number;
};

export const Route = createFileRoute("/kesfet")({
  staticData: { sitemap: true },
  validateSearch: (s: Record<string, unknown>): Search => {
    const out: Search = {};
    const q = s["q"];
    if (typeof q === "string" && q.trim()) out.q = q.slice(0, 100);
    const k = s["kullanici"];
    if (typeof k === "string" && k.trim()) out.kullanici = k.slice(0, 40);
    const sinav = s["sinav"];
    if (isExam(sinav)) out.sinav = sinav;
    const ders = s["ders"];
    if (isSubject(ders)) out.ders = ders;
    if (isDifficulty(s["zorluk"])) out.zorluk = s["zorluk"];
    const konu = s["konu"];
    if (typeof konu === "string" && konu) out.konu = konu;
    const alt = s["altkonu"];
    if (out.konu && typeof alt === "string" && alt) out.altkonu = alt;
    if (s["cozumlu"] === true || s["cozumlu"] === "true") out.cozumlu = true;
    if (s["resmi"] === true || s["resmi"] === "true") out.resmi = true;
    const sirala = s["sirala"];
    if (sirala === "begeni" || sirala === "kayit") out.sirala = sirala;
    const sayfa = Number(s["sayfa"]);
    if (Number.isInteger(sayfa) && sayfa > 1) out.sayfa = sayfa;
    return out;
  },
  head: () => ({
    meta: [
      { title: "Keşfet – TYT ve AYT sorularında ara | Rotanet" },
      { name: "description", content: "TYT ve AYT sorularını derse, konuya, kullanıcıya ve çözüm durumuna göre filtrele; en yeni ve en çok beğenilen soruları keşfet." },
      { property: "og:title", content: "Keşfet – Rotanet" },
      { property: "og:description", content: "TYT ve AYT sorularını derse, konuya ve çözüm durumuna göre filtrele." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ExplorePage,
});

const selectClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm";

function ExplorePage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [q, setQ] = useState(search.q ?? "");
  const [kullanici, setKullanici] = useState(search.kullanici ?? "");
  useEffect(() => setQ(search.q ?? ""), [search.q]);
  useEffect(() => setKullanici(search.kullanici ?? ""), [search.kullanici]);

  const topics = useQuery({ queryKey: ["topics"], queryFn: fetchTopics });
  const subtopics = useQuery({ queryKey: ["topics", "sub"], queryFn: fetchSubtopics });
  const page = search.sayfa ?? 1;
  const query = useQuery({
    queryKey: ["questions", "explore", search],
    queryFn: () =>
      fetchQuestions({
        page,
        sort: search.sirala ?? "yeni",
        ...(search.q ? { q: search.q } : {}),
        ...(search.kullanici ? { username: search.kullanici } : {}),
        ...(search.sinav ? { exam: search.sinav } : {}),
        ...(search.ders ? { subject: search.ders } : {}),
        ...(search.zorluk ? { difficulty: search.zorluk } : {}),
        ...(search.konu ? { topicId: search.konu } : {}),
        ...(search.altkonu ? { subtopicId: search.altkonu } : {}),
        ...(search.cozumlu ? { solved: true } : {}),
        ...(search.resmi ? { officialOnly: true } : {}),
      }),
  });

  const set = (patch: Partial<Record<keyof Search, string | boolean | number | undefined>>) =>
    void navigate({
      to: ".",
      search: (prev) => {
        const next: Record<string, unknown> = { ...prev, sayfa: undefined, ...patch };
        for (const key of Object.keys(next)) if (next[key] === undefined || next[key] === "" || next[key] === false) delete next[key];
        return next as Search;
      },
    });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    set({ q: q.trim(), kullanici: kullanici.trim() });
  };

  const topicOptions = (topics.data ?? []).filter((t) => (!search.sinav || t.exam_type === search.sinav) && (!search.ders || t.subject === search.ders));
  const subOptions = (subtopics.data ?? []).filter((x) => x.topic_id === search.konu);
  const hasFilters = Object.keys(search).length > 0;

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Keşfet</h1>
      <p className="mt-1 text-sm text-muted-foreground">Soruları sınav türüne, derse, üniteye, konuya ve kullanıcıya göre filtrele.</p>

      <form onSubmit={onSubmit} className="mt-5 rounded-2xl border border-border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="f-q">Soru başlığı</Label>
            <Input id="f-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Örn. türev" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-user">Kullanıcı</Label>
            <Input id="f-user" value={kullanici} onChange={(e) => setKullanici(e.target.value)} placeholder="kullanıcı adı" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-exam">Sınav türü</Label>
            <select id="f-exam" className={selectClass} value={search.sinav ?? ""} onChange={(e) => set({ sinav: e.target.value, konu: undefined, altkonu: undefined })}>
              <option value="">Tüm sınav türleri</option>
              {EXAMS.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-subject">Ders</Label>
            <select id="f-subject" className={selectClass} value={search.ders ?? ""} onChange={(e) => set({ ders: e.target.value, konu: undefined, altkonu: undefined })}>
              <option value="">Tüm dersler</option>
              {SUBJECTS.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-topic">Ünite</Label>
            <select id="f-topic" className={selectClass} value={search.konu ?? ""} onChange={(e) => set({ konu: e.target.value, altkonu: undefined })}>
              <option value="">Tüm üniteler</option>
              {topicOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {search.sinav ? "" : ` (${t.exam_type})`}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-subtopic">Konu</Label>
            <select id="f-subtopic" className={selectClass} value={search.altkonu ?? ""} disabled={subOptions.length === 0} onChange={(e) => set({ altkonu: e.target.value })}>
              <option value="">{!search.konu ? "Önce ünite seç" : subOptions.length ? "Tüm konular" : "Bu ünitede konu yok"}</option>
              {subOptions.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-sort">Sıralama</Label>
            <select id="f-sort" className={selectClass} value={search.sirala ?? "yeni"} onChange={(e) => set({ sirala: e.target.value === "yeni" ? undefined : e.target.value })}>
              <option value="yeni">En yeni</option>
              <option value="begeni">En çok beğenilen</option>
              <option value="kayit">En çok kaydedilen</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <DifficultyPicker label="Zorluk derecesi" value={search.zorluk ?? ""} onChange={(value) => set({ zorluk: value })} emptyLabel="Tüm zorluklar" />
          </div>
          <label className="flex items-center gap-2 self-end pb-2.5 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={search.resmi ?? false} onChange={(e) => set({ resmi: e.target.checked })} />
            Yalnızca resmi sorular
          </label>
          <label className="flex items-center gap-2 self-end pb-2.5 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={search.cozumlu ?? false} onChange={(e) => set({ cozumlu: e.target.checked })} />
            Yalnızca çözümü olanlar
          </label>
          <div className="flex items-end gap-2">
            <Button type="submit" className="flex-1">
              Ara
            </Button>
            {hasFilters ? (
              <Button type="button" variant="outline" onClick={() => void navigate({ to: ".", search: {} })}>
                Temizle
              </Button>
            ) : null}
          </div>
        </div>
      </form>

      <div className="mt-6">
        {query.isPending ? (
          <QuestionGridSkeleton count={6} />
        ) : query.isError ? (
          <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        ) : query.data.items.length === 0 ? (
          <EmptyState icon={SearchX} title="Sonuç bulunamadı" text={hasFilters ? "Filtreleri değiştirip tekrar dene." : "Henüz paylaşılmış soru yok. İlk soruyu sen paylaşabilirsin."} />
        ) : (
          <>
            <p className="mb-3 text-sm text-muted-foreground">{query.data.total} soru bulundu</p>
            <QuestionGrid items={query.data.items} priorityFirst />
            <Pager page={page} total={query.data.total} pageSize={PAGE_SIZE} onPage={(p) => set({ sayfa: p > 1 ? p : undefined })} />
          </>
        )}
      </div>
    </div>
  );
}
