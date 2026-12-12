import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { fetchCoachCode, fetchCoachLinks, fetchTopics, fetchTrials } from "@/lib/data";
import { isTrack, trackOf, TRACKS, TRIAL_COUNT, type TrackKey, type TrialTrack } from "@/lib/trials";
import { ErrorState, LoadingState } from "@/components/common";
import { CoachRoster, Distribution, MyCoaches, SummaryCards, TacticBoxes, TopTopics, TrialEntry, TrialTable } from "@/components/trial-panels";

type Search = { panel?: "koc"; alan?: TrackKey; deneme?: number; ogrenci?: string };

export const Route = createFileRoute("/_authenticated/deneme")({
  validateSearch: (s: Record<string, unknown>): Search => {
    const out: Search = {};
    if (s["panel"] === "koc") out.panel = "koc";
    if (isTrack(s["alan"])) out.alan = s["alan"];
    const no = Number(s["deneme"]);
    if (Number.isInteger(no) && no >= 1 && no <= TRIAL_COUNT) out.deneme = no;
    const student = s["ogrenci"];
    if (typeof student === "string" && /^[0-9a-f-]{36}$/i.test(student)) out.ogrenci = student;
    return out;
  },
  head: () => ({
    meta: [
      { title: "Deneme Takibi – Koç ve öğrenci paneli | SoruKampüs" },
      { name: "description", content: "15 denemelik tabloda netini, süreni ve konu hatalarını takip et; koçunla paylaş ve AI taktik analizi al." },
      { property: "og:title", content: "Deneme Takibi – SoruKampüs" },
      { property: "og:description", content: "Deneme netlerini, süreni ve konu hatalarını takip et; koçunla paylaş." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: TrialsPage,
});

const TAB = "rounded-2xl border px-3 py-2.5 text-center text-sm font-semibold transition-colors";
const tab = (active: boolean) => `${TAB} ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/50"}`;

function TrackTabs({ track, search }: { track: TrialTrack; search: Search }) {
  return (
    <nav aria-label="Deneme alanı" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {TRACKS.map((t) => (
        <Link key={t.key} to="/deneme" search={{ ...(search.panel ? { panel: search.panel } : {}), ...(search.ogrenci ? { ogrenci: search.ogrenci } : {}), alan: t.key }} aria-current={t.key === track.key ? "page" : undefined} className={tab(t.key === track.key)}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

function TrialsPage() {
  const search = Route.useSearch();
  const { user } = useAuth();
  const coach = search.panel === "koc";
  if (!user) return <LoadingState />;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Deneme Takibi</h1>
        <p className="mt-1 text-sm text-muted-foreground">{coach ? "Öğrencilerinin deneme tablosunu, hata dağılımını ve süresini incele." : "15 denemeni gir; netini, süreni ve en çok hata yaptığın konuları takip et."}</p>
      </div>
      <nav aria-label="Panel" className="grid max-w-sm grid-cols-2 gap-2">
        <Link to="/deneme" search={search.alan ? { alan: search.alan } : {}} aria-current={coach ? undefined : "page"} className={tab(!coach)}>Öğrenci paneli</Link>
        <Link to="/deneme" search={{ panel: "koc", ...(search.alan ? { alan: search.alan } : {}) }} aria-current={coach ? "page" : undefined} className={tab(coach)}>Koç paneli</Link>
      </nav>
      {coach ? <CoachPanel userId={user.id} search={search} /> : <StudentPanel userId={user.id} search={search} />}
    </div>
  );
}

function StudentPanel({ userId, search }: { userId: string; search: Search }) {
  const navigate = Route.useNavigate();
  const track = trackOf(search.alan ?? "ayt-fen");
  const trials = useQuery({ queryKey: ["trials", userId, track.key], queryFn: () => fetchTrials(userId, track.key) });
  const topics = useQuery({ queryKey: ["topics"], queryFn: fetchTopics });
  const links = useQuery({ queryKey: ["coach", "links", userId], queryFn: fetchCoachLinks });
  if (trials.isPending) return <><TrackTabs track={track} search={search} /><LoadingState /></>;
  if (trials.isError) return <ErrorState message={trials.error.message} onRetry={() => void trials.refetch()} />;
  const list = trials.data;
  const filled = new Set(list.map((t) => t.position));
  // Opens the first empty slot unless the student picked one.
  const firstEmpty = Array.from({ length: TRIAL_COUNT }, (_, i) => i + 1).find((n) => !filled.has(n)) ?? TRIAL_COUNT;
  const position = search.deneme ?? firstEmpty;
  const current = list.find((t) => t.position === position);
  const pick = (no: number) => void navigate({ to: ".", search: (prev) => ({ ...prev, deneme: no }), resetScroll: false });
  return (
    <>
      <TrackTabs track={track} search={search} />
      <SummaryCards track={track} trials={list} />
      <nav aria-label="Deneme seç" className="flex flex-wrap gap-1.5">
        {Array.from({ length: TRIAL_COUNT }, (_, i) => i + 1).map((no) => (
          <button key={no} type="button" aria-pressed={no === position} aria-label={`${no}. deneme${filled.has(no) ? " (girildi)" : ""}`} onClick={() => pick(no)} className={`relative size-10 rounded-xl border text-sm font-bold tabular-nums transition-colors ${no === position ? "border-primary bg-primary text-primary-foreground" : filled.has(no) ? "border-primary/40 bg-accent" : "border-border bg-card hover:border-primary/50"}`}>
            {no}
          </button>
        ))}
      </nav>
      <TrialEntry key={`${track.key}-${position}-${current ? "saved" : "new"}`} track={track} position={position} trial={current} topics={topics.data ?? []} userId={userId} />
      <TrialTable track={track} trials={list} selected={position} onPick={pick} fileName={`denemeler-${track.key}`} />
      <TopTopics track={track} trials={list} topics={topics.data ?? []} />
      <TacticBoxes key={track.key} track={track} trials={list} position={position} />
      <MyCoaches links={(links.data ?? []).filter((l) => l.student_id === userId)} />
    </>
  );
}

function CoachPanel({ userId, search }: { userId: string; search: Search }) {
  const navigate = Route.useNavigate();
  const track = trackOf(search.alan ?? "ayt-fen");
  const code = useQuery({ queryKey: ["coach", "code", userId], queryFn: () => fetchCoachCode(userId) });
  const links = useQuery({ queryKey: ["coach", "links", userId], queryFn: fetchCoachLinks });
  const students = (links.data ?? []).filter((l) => l.coach_id === userId);
  const student = students.find((l) => l.student_id === search.ogrenci);
  const studentId = student?.student_id;
  const trials = useQuery({ queryKey: ["trials", studentId, track.key], queryFn: () => fetchTrials(studentId ?? "", track.key), enabled: !!studentId });
  const topics = useQuery({ queryKey: ["topics"], queryFn: fetchTopics });
  if (code.isPending || links.isPending) return <LoadingState />;
  if (code.isError || links.isError) return <ErrorState message={(code.error ?? links.error)?.message ?? "Veriler yüklenemedi."} onRetry={() => { void code.refetch(); void links.refetch(); }} />;
  return (
    <>
      <CoachRoster code={code.data} students={students} selectedId={studentId} onPick={(id) => void navigate({ to: ".", search: (prev) => ({ ...prev, ogrenci: id }), resetScroll: false })} />
      {!student ? (
        students.length ? <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">Tablosunu görmek için listeden bir öğrenci seç.</p> : null
      ) : (
        <>
          <h2 className="pt-2 text-lg font-bold tracking-tight">{student.student_name}</h2>
          <TrackTabs track={track} search={search} />
          {trials.isPending ? <LoadingState /> : trials.isError ? <ErrorState message={trials.error.message} onRetry={() => void trials.refetch()} /> : (
            <>
              <SummaryCards track={track} trials={trials.data} />
              <TrialTable track={track} trials={trials.data} fileName={`denemeler-${track.key}-ogrenci`} />
              <Distribution track={track} trials={trials.data} />
              <TopTopics track={track} trials={trials.data} topics={topics.data ?? []} />
              <TacticBoxes key={`${student.student_id}-${track.key}`} track={track} trials={trials.data} studentId={student.student_id} coachFirst />
            </>
          )}
        </>
      )}
    </>
  );
}
