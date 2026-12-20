import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LineChart as LineChartIcon } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { fetchCoachLinks, fetchStudySessions, fetchTopics, fetchTrials } from "@/lib/data";
import { istanbulDate } from "@/lib/study";
import { isTrack, trackOf, TRACKS, TRIAL_COUNT, type TrackKey, type TrialTrack } from "@/lib/trials";
import { PageHeader } from "@/components/charts";
import { ErrorState, LoadingState } from "@/components/common";
import { CoachNotes, NetChart, StudyOverview } from "@/components/coach-panels";
import { Distribution, MyCoaches, SectionNetChart, SummaryCards, TacticBoxes, TargetCard, TopTopics, TrialEntry, TrialTable } from "@/components/trial-panels";

type Search = { alan?: TrackKey; deneme?: number };

export const Route = createFileRoute("/_authenticated/deneme")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): Search => {
    const out: Search = {};
    if (isTrack(s["alan"])) out.alan = s["alan"];
    const no = Number(s["deneme"]);
    if (Number.isInteger(no) && no >= 1 && no <= TRIAL_COUNT) out.deneme = no;
    return out;
  },
  head: () => ({
    meta: [
      { title: "Öğrenci Takip – Deneme ve çalışma analizi | Rotanet" },
      { name: "description", content: "20 denemelik tabloda netini, süreni ve konu hatalarını takip et; koçunla paylaş ve AI taktik analizi al." },
      { property: "og:title", content: "Öğrenci Takip – Rotanet" },
      { property: "og:description", content: "Deneme netlerini, süreni ve konu hatalarını takip et; koçunla paylaş." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: TrialsPage,
});

const TAB = "rounded-2xl border px-3 py-2.5 text-center text-sm font-semibold transition-colors";
const tab = (active: boolean) => `${TAB} ${active ? "border-primary bg-primary text-primary-foreground shadow-glow" : "border-border bg-card hover:border-primary/50"}`;
const EXAM_TABS = ["TYT", "AYT"] as const;

/** TYT / AYT first, then the areas of the chosen exam. */
function TrackTabs({ track }: { track: TrialTrack }) {
  return (
    <div className="space-y-2">
      <nav aria-label="Sınav" className="grid max-w-xs grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
        {EXAM_TABS.map((exam) => {
          const first = TRACKS.find((t) => t.exam === exam);
          return first ? (
            <Link key={exam} to="/deneme" search={{ alan: first.key }} resetScroll={false} aria-current={track.exam === exam ? "page" : undefined} className={`rounded-xl py-2 text-center text-sm font-bold transition-colors ${track.exam === exam ? "bg-card text-primary shadow-card" : "text-muted-foreground hover:text-foreground"}`}>{exam}</Link>
          ) : null;
        })}
      </nav>
      <nav aria-label="Deneme alanı" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {TRACKS.filter((t) => t.exam === track.exam).map((t) => (
          <Link key={t.key} to="/deneme" search={{ alan: t.key }} resetScroll={false} aria-current={t.key === track.key ? "page" : undefined} className={tab(t.key === track.key)}>{t.label}</Link>
        ))}
      </nav>
    </div>
  );
}

function TrialsPage() {
  const search = Route.useSearch();
  const { user, profile } = useAuth();
  const navigate = Route.useNavigate();
  const userId = user?.id ?? "";
  const track = trackOf(search.alan ?? "ayt-fen");
  const trials = useQuery({ queryKey: ["trials", userId, track.key], queryFn: () => fetchTrials(userId, track.key), enabled: !!userId });
  const topics = useQuery({ queryKey: ["topics"], queryFn: fetchTopics });
  const links = useQuery({ queryKey: ["coach", "links", userId], queryFn: fetchCoachLinks, enabled: !!userId });
  const study = useQuery({ queryKey: ["study", userId], queryFn: () => fetchStudySessions(userId), enabled: !!userId });
  if (!user) return <LoadingState />;
  const header = <PageHeader icon={LineChartIcon} title="Öğrenci Takip" subtitle={`${TRIAL_COUNT} denemeni gir; netini, süreni ve eksik konularını tek ekranda gör.`} />;
  if (trials.isPending) return <div className="space-y-4">{header}<TrackTabs track={track} /><LoadingState /></div>;
  if (trials.isError) return <div className="space-y-4">{header}<ErrorState message={trials.error.message} onRetry={() => void trials.refetch()} /></div>;
  const list = trials.data;
  const filled = new Set(list.map((t) => t.position));
  // Opens the first empty slot unless the student picked one.
  const firstEmpty = Array.from({ length: TRIAL_COUNT }, (_, i) => i + 1).find((n) => !filled.has(n)) ?? TRIAL_COUNT;
  const position = search.deneme ?? firstEmpty;
  const current = list.find((t) => t.position === position);
  const pick = (no: number) => void navigate({ to: ".", search: (prev) => ({ ...prev, deneme: no }), resetScroll: false });
  const myLinks = (links.data ?? []).filter((l) => l.student_id === userId);
  return (
    <div className="space-y-4">
      {header}
      <TrackTabs track={track} />
      <SummaryCards track={track} trials={list} />
      <TargetCard key={`target-${track.key}`} track={track} trials={list} userId={userId} editable />
      <NetChart track={track} trials={list} />
      <SectionNetChart key={`section-${track.key}`} track={track} trials={list} />
      <nav aria-label="Deneme seç" className="flex flex-wrap gap-1.5">
        {Array.from({ length: TRIAL_COUNT }, (_, i) => i + 1).map((no) => (
          <button key={no} type="button" aria-pressed={no === position} aria-label={`${no}. deneme${filled.has(no) ? " (girildi)" : ""}`} onClick={() => pick(no)} className={`relative size-10 cursor-pointer rounded-xl border text-sm font-bold tabular-nums transition-colors ${no === position ? "border-primary bg-primary text-primary-foreground" : filled.has(no) ? "border-primary/40 bg-accent" : "border-border bg-card hover:border-primary/50"}`}>
            {no}
          </button>
        ))}
      </nav>
      <TrialEntry key={`${track.key}-${position}-${current ? "saved" : "new"}`} track={track} position={position} trial={current} topics={topics.data ?? []} userId={userId} />
      <TrialTable track={track} trials={list} selected={position} onPick={pick} fileName={`denemeler-${track.key}`} />
      <Distribution track={track} trials={list} />
      <TopTopics track={track} trials={list} topics={topics.data ?? []} />
      <StudyOverview sessions={study.data ?? []} today={istanbulDate()} {...(profile ? { dailyGoal: profile.daily_goal_minutes, weeklyGoal: profile.weekly_goal_minutes } : {})} />
      <TacticBoxes key={track.key} track={track} trials={list} position={position} />
      {myLinks.length ? <CoachNotes studentId={userId} userId={userId} links={myLinks} /> : null}
      <MyCoaches links={myLinks} />
    </div>
  );
}
