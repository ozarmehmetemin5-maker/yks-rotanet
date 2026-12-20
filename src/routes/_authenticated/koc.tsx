import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { GraduationCap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { fetchCoachCode, fetchCoachLinks, fetchRoles, fetchStudySessions, fetchTopics, fetchTrials } from "@/lib/data";
import { istanbulDate } from "@/lib/study";
import { isTrack, trackOf, TRACKS, type TrackKey } from "@/lib/trials";
import { PageHeader } from "@/components/charts";
import { ErrorState, LoadingState } from "@/components/common";
import { CoachNotes, NetChart, StudyOverview } from "@/components/coach-panels";
import { CoachRoster, Distribution, SectionNetChart, SummaryCards, TacticBoxes, TargetCard, TopTopics, TrialTable } from "@/components/trial-panels";

type Search = { alan?: TrackKey; ogrenci?: string };

export const Route = createFileRoute("/_authenticated/koc")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): Search => {
    const out: Search = {};
    if (isTrack(s["alan"])) out.alan = s["alan"];
    const student = s["ogrenci"];
    if (typeof student === "string" && /^[0-9a-f-]{36}$/i.test(student)) out.ogrenci = student;
    return out;
  },
  // Typing the address is not enough: only the administrator and authorised coaches get in.
  // This only decides the screen; students' data is protected by the database rules either way.
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    const roles = data.user ? await fetchRoles(data.user.id) : [];
    if (!roles.includes("admin") && !roles.includes("coach")) throw redirect({ to: "/" });
  },
  head: () => ({
    meta: [
      { title: "Koç Paneli – Öğrenci takibi | Rotanet" },
      { name: "description", content: "Yetkili koçlar için öğrenci deneme tablosu, çalışma takibi ve AI analiz." },
      { property: "og:title", content: "Koç Paneli – Rotanet" },
      { property: "og:description", content: "Yetkili koçlar için öğrenci takibi." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CoachPage,
});

const TAB = "rounded-2xl border px-3 py-2.5 text-center text-sm font-semibold transition-colors";

function CoachPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const track = trackOf(search.alan ?? "ayt-fen");
  const code = useQuery({ queryKey: ["coach", "code", userId], queryFn: () => fetchCoachCode(userId), enabled: !!userId });
  const links = useQuery({ queryKey: ["coach", "links", userId], queryFn: fetchCoachLinks, enabled: !!userId });
  const students = (links.data ?? []).filter((l) => l.coach_id === userId);
  const student = students.find((l) => l.student_id === search.ogrenci);
  const studentId = student?.student_id;
  const trials = useQuery({ queryKey: ["trials", studentId, track.key], queryFn: () => fetchTrials(studentId ?? "", track.key), enabled: !!studentId });
  const study = useQuery({ queryKey: ["study", studentId], queryFn: () => fetchStudySessions(studentId ?? ""), enabled: !!studentId });
  const topics = useQuery({ queryKey: ["topics"], queryFn: fetchTopics });
  const header = <PageHeader icon={GraduationCap} title="Koç Paneli" subtitle="Öğrencilerinin denemelerini, çalışma süresini ve eksik konularını takip et." />;
  if (!user || code.isPending || links.isPending) return <div className="space-y-4">{header}<LoadingState /></div>;
  if (code.isError || links.isError) return <div className="space-y-4">{header}<ErrorState message={(code.error ?? links.error)?.message ?? "Veriler yüklenemedi."} onRetry={() => { void code.refetch(); void links.refetch(); }} /></div>;
  return (
    <div className="space-y-4">
      {header}
      <CoachRoster code={code.data} students={students} selectedId={studentId} onPick={(id) => void navigate({ to: ".", search: (prev) => ({ ...prev, ogrenci: id }), resetScroll: false })} />
      {!student ? (
        students.length ? <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">Tablosunu görmek için listeden bir öğrenci seç.</p> : null
      ) : (
        <>
          <h2 className="pt-2 text-xl font-extrabold tracking-tight">{student.student_name}</h2>
          <StudyOverview sessions={study.data ?? []} today={istanbulDate()} />
          <nav aria-label="Deneme alanı" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {TRACKS.map((t) => (
              <Link key={t.key} to="/koc" search={{ ogrenci: student.student_id, alan: t.key }} resetScroll={false} aria-current={t.key === track.key ? "page" : undefined} className={`${TAB} ${t.key === track.key ? "border-primary bg-primary text-primary-foreground shadow-glow" : "border-border bg-card hover:border-primary/50"}`}>{t.label}</Link>
            ))}
          </nav>
          {trials.isPending ? <LoadingState /> : trials.isError ? <ErrorState message={trials.error.message} onRetry={() => void trials.refetch()} /> : (
            <>
              <SummaryCards track={track} trials={trials.data} />
              <TargetCard key={`target-${student.student_id}-${track.key}`} track={track} trials={trials.data} userId={student.student_id} editable={false} />
              <NetChart track={track} trials={trials.data} />
              <SectionNetChart key={`section-${student.student_id}-${track.key}`} track={track} trials={trials.data} />
              <TrialTable track={track} trials={trials.data} fileName={`denemeler-${track.key}-ogrenci`} />
              <Distribution track={track} trials={trials.data} />
              <TopTopics track={track} trials={trials.data} topics={topics.data ?? []} />
              <TacticBoxes key={`${student.student_id}-${track.key}`} track={track} trials={trials.data} studentId={student.student_id} coachFirst />
            </>
          )}
          <CoachNotes studentId={student.student_id} userId={userId} links={students} />
        </>
      )}
    </div>
  );
}
