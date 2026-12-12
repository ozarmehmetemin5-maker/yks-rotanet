import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Compass, Flame, LineChart, MessagesSquare, Shapes, Target, Timer, Trophy, type LucideIcon } from "lucide-react";
import { fetchLeaderboard, fetchSolvedCount, fetchStudySessions, type ProfileItem } from "@/lib/data";
import { packageAllows, timeAgo, type PackageArea } from "@/lib/constants";
import { formatMinutes, istanbulDate, minutesOn, rankArena, realCount, streak, weekBars, weekMinutes } from "@/lib/study";
import { BarChart, CountUp, ProgressRing, StatCard } from "./charts";
import { UserAvatar } from "./common";
import { CARD } from "./study-panels";

type Quick = { to: "/kesfet" | "/sohbet" | "/arena" | "/odak" | "/deneme" | "/atolye"; title: string; text: string; icon: LucideIcon; area?: PackageArea };
const QUICK: Quick[] = [
  { to: "/kesfet", title: "Sorular", text: "Soruları keşfet, çözümünü ekle.", icon: Compass, area: "sorular" },
  { to: "/sohbet", title: "Kampüs Sohbeti", text: "Takıldığın soruyu birlikte çözelim.", icon: MessagesSquare, area: "sohbet" },
  { to: "/arena", title: "Çalışma Arenası", text: "Bugün kim daha çok çalıştı?", icon: Trophy },
  { to: "/odak", title: "Odak Modu", text: "Kronometreyi başlat, odaklan.", icon: Timer },
  { to: "/deneme", title: "Öğrenci Takip", text: "20 denemelik tablon ve analizin.", icon: LineChart, area: "takip" },
  { to: "/atolye", title: "Görsel Atölye", text: "Grafik, türev ve integrali keşfet.", icon: Shapes, area: "sorular" },
];

/** Quick links to every area the visitor's package opens. */
export function QuickAccess({ pkg }: { pkg: string | null }) {
  return (
    <section aria-label="Hızlı erişim">
      <h2 className="mb-3 text-xl font-bold tracking-tight">Hızlı erişim</h2>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {QUICK.filter((q) => !q.area || packageAllows(pkg, q.area)).map((q) => (
          <li key={q.to} className="min-w-0">
            <Link to={q.to} className="lift group flex h-full min-w-0 flex-col rounded-2xl border border-border bg-card p-4 shadow-card">
              <span className="bg-brand flex size-10 items-center justify-center rounded-xl text-primary-foreground"><q.icon className="size-5" /></span>
              <span className="mt-3 flex items-center gap-1 text-sm font-bold">{q.title} <ArrowRight className="size-4 text-primary transition-transform group-hover:translate-x-1" /></span>
              <span className="mt-0.5 text-xs text-muted-foreground">{q.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The signed-in student's own numbers: today, streak, week, goal, recent activity and the top three. */
export function HomeDashboard({ profile }: { profile: ProfileItem }) {
  const userId = profile.id;
  const today = istanbulDate();
  const study = useQuery({ queryKey: ["study", userId], queryFn: () => fetchStudySessions(userId) });
  const solved = useQuery({ queryKey: ["study", "solved", userId], queryFn: () => fetchSolvedCount(userId) });
  const board = useQuery({ queryKey: ["arena", "board"], queryFn: fetchLeaderboard });
  const sessions = study.data ?? [];
  const todayMinutes = minutesOn(sessions, today);
  const goal = profile.daily_goal_minutes;
  const bars = weekBars(sessions, today);
  const rows = board.data ?? [];
  const top = rankArena(rows, "gunluk", realCount(rows) < 3).slice(0, 3);
  const medal = ["bg-gold", "bg-silver", "bg-bronze"];

  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Timer} label="Bugünkü çalışma" value={<CountUp value={todayMinutes} format={formatMinutes} />} hint={`Hedef ${formatMinutes(goal)}`} />
        <StatCard icon={CheckCircle2} label="Toplam çözülen soru" value={<CountUp value={solved.data ?? 0} />} tone="success" hint="Eklediğin çözümler" />
        <StatCard icon={Flame} label="Çalışma serisi" value={<><CountUp value={streak(sessions, today)} /> gün</>} tone="gold" hint="Üst üste çalışılan gün" />
        <StatCard icon={Target} label="Bu hafta" value={<CountUp value={weekMinutes(sessions, today)} format={formatMinutes} />} tone="violet" hint={`Haftalık hedef ${formatMinutes(profile.weekly_goal_minutes)}`} />
      </dl>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className={`${CARD} lg:col-span-2`}>
          <h2 className="text-base font-bold tracking-tight">Haftalık ilerleme</h2>
          <div className="mt-5"><BarChart bars={bars.map((b) => ({ label: b.label, value: b.minutes, active: b.date === today }))} goal={goal} /></div>
        </section>
        <section className={`${CARD} flex flex-col items-center text-center`}>
          <h2 className="self-start text-base font-bold tracking-tight">Günün çalışma hedefi</h2>
          <div className="mt-4">
            <ProgressRing value={todayMinutes / goal} label={`Günlük hedefin yüzde ${Math.min(100, Math.round((todayMinutes / goal) * 100))} kadarı tamamlandı`}>
              <span className="text-2xl font-extrabold tabular-nums">%{Math.min(100, Math.round((todayMinutes / goal) * 100))}</span>
              <span className="text-[11px] text-muted-foreground">{formatMinutes(todayMinutes)} / {formatMinutes(goal)}</span>
            </ProgressRing>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">{todayMinutes >= goal ? "Bugünkü hedefini tamamladın. Harikasın!" : `Hedefe ${formatMinutes(goal - todayMinutes)} kaldı.`}</p>
          <Link to="/odak" className="mt-3 text-sm font-semibold text-primary hover:underline">Odak Modu’nu başlat</Link>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={CARD}>
          <h2 className="text-base font-bold tracking-tight">Son aktiviteler</h2>
          {sessions.length ? (
            <ul className="mt-3 space-y-2">
              {sessions.slice(0, 5).map((s) => (
                <li key={s.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                  <span className={`flex size-8 items-center justify-center rounded-lg ${s.source === "focus" ? "bg-violet/10 text-violet" : "bg-primary/10 text-primary"}`}><Timer className="size-4" /></span>
                  <span className="min-w-0 truncate"><strong>{formatMinutes(s.minutes)}</strong> {s.source === "focus" ? "odak çalışması" : "çalışma"}{s.note && s.source !== "focus" ? ` · ${s.note}` : ""}</span>
                  <span className="whitespace-nowrap text-xs text-muted-foreground">{timeAgo(s.created_at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Henüz çalışma kaydın yok. <Link to="/arena" className="font-semibold text-primary hover:underline">İlk süreni ekle</Link>.</p>
          )}
        </section>
        <section className={CARD}>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <h2 className="text-base font-bold tracking-tight">Bugünün liderleri</h2>
            <Link to="/arena" className="text-sm font-semibold text-primary hover:underline">Arenaya git</Link>
          </div>
          {top.length ? (
            <ol className="mt-3 space-y-2">
              {top.map((r, i) => (
                <li key={`${r.rank}-${r.display_name}`} className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                  <span className={`flex size-7 items-center justify-center rounded-full text-xs font-extrabold text-navy ${medal[i] ?? "bg-muted"}`}>{r.rank}</span>
                  <UserAvatar src={null} name={r.display_name} className="size-8 text-xs" />
                  <span className="min-w-0 truncate font-semibold">{r.display_name}{r.user_id === userId ? " (Sen)" : ""}{r.is_sample ? <span className="ml-1.5 rounded-full border border-border bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">Örnek</span> : null}</span>
                  <span className="whitespace-nowrap font-bold tabular-nums">{formatMinutes(r.minutes)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Sıralama yükleniyor…</p>
          )}
        </section>
      </div>
    </div>
  );
}
