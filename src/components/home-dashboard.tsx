import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Compass, LineChart, MessagesSquare, Shapes, Timer, Trophy, type LucideIcon } from "lucide-react";
import { fetchLeaderboard, type ProfileItem } from "@/lib/data";
import { packageAllows, timeAgo, type PackageArea } from "@/lib/constants";
import { formatMinutes, rankArena, realCount, weekBars } from "@/lib/study";
import { BarChart } from "./charts";
import { UserAvatar } from "./common";
import type { ProgressData } from "./progress-panels";

const CARD = "min-w-0 rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5";

type Quick = { to: "/kesfet" | "/sohbet" | "/arena" | "/deneme" | "/atolye"; title: string; text: string; icon: LucideIcon; area?: PackageArea };
const QUICK: Quick[] = [
  { to: "/kesfet", title: "Sorular", text: "Soruları keşfet, çözümünü ekle.", icon: Compass, area: "sorular" },
  { to: "/sohbet", title: "Rotanet Sohbet", text: "Takıldığın soruyu birlikte çözelim.", icon: MessagesSquare, area: "sohbet" },
  { to: "/arena", title: "Çalışma Arenası", text: "Bugün kim daha çok çalıştı?", icon: Trophy },
  { to: "/deneme", title: "Öğrenci Takip", text: "20 denemelik tablon ve analizin.", icon: LineChart, area: "takip" },
  { to: "/atolye", title: "Görsel Atölye", text: "Grafik, türev ve integrali keşfet.", icon: Shapes, area: "sorular" },
];

/** Quick links to every area the visitor's package opens, as a plain list. */
export function QuickAccess({ pkg }: { pkg: string | null }) {
  return (
    <section aria-label="Hızlı erişim">
      <h2 className="mb-3 text-lg font-bold tracking-tight">Hızlı erişim</h2>
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card sm:grid sm:grid-cols-2 sm:gap-px sm:divide-y-0 sm:bg-border lg:grid-cols-3">
        {QUICK.filter((q) => !q.area || packageAllows(pkg, q.area)).map((q) => (
          <li key={q.to} className="min-w-0 bg-card">
            <Link to={q.to} className="group grid min-h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/60">
              <q.icon className="size-5 text-primary" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{q.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{q.text}</span>
              </span>
              <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The slower-moving numbers below the feed: this week's bars, recent study records and today's top three. */
export function HomeDashboard({ profile, data }: { profile: ProfileItem; data: ProgressData }) {
  const userId = profile.id;
  const { sessions, today } = data;
  const board = useQuery({ queryKey: ["arena", "board"], queryFn: fetchLeaderboard });
  const bars = weekBars(sessions, today);
  const rows = board.data ?? [];
  const top = rankArena(rows, "gunluk", realCount(rows) < 3).slice(0, 3);
  const medal = ["bg-gold", "bg-silver", "bg-bronze"];

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <section className={`${CARD} lg:col-span-3`}>
        <h2 className="text-base font-bold tracking-tight">Haftalık ilerleme</h2>
        <div className="mt-5"><BarChart bars={bars.map((b) => ({ label: b.label, value: b.minutes, active: b.date === today }))} goal={profile.daily_goal_minutes} /></div>
      </section>
      <section className={`${CARD} lg:col-span-2`}>
        <h2 className="text-base font-bold tracking-tight">Son aktiviteler</h2>
        {sessions.length ? (
          <ul className="mt-3 divide-y divide-border">
            {sessions.slice(0, 5).map((s) => (
              <li key={s.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2.5 text-sm">
                <Timer className="size-4 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0 truncate"><strong>{formatMinutes(s.minutes)}</strong> {s.source === "focus" ? "odak çalışması" : "çalışma"}{s.note && s.source !== "focus" ? ` · ${s.note}` : ""}</span>
                <span className="whitespace-nowrap text-xs text-muted-foreground">{timeAgo(s.created_at)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Henüz çalışma kaydın yok. <Link to="/arena" className="font-semibold text-primary hover:underline">İlk süreni ekle, serini başlat</Link>.</p>
        )}
      </section>
      <section className={CARD}>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <h2 className="text-base font-bold tracking-tight">Bugünün liderleri</h2>
          <Link to="/arena" className="text-sm font-semibold text-primary hover:underline">Arena</Link>
        </div>
        {board.isPending ? (
          <div role="status" className="mt-3 space-y-2"><span className="sr-only">Sıralama yükleniyor…</span>{[0, 1, 2].map((i) => <div key={i} aria-hidden="true" className="skeleton h-9 rounded-lg" />)}</div>
        ) : top.length ? (
          <ol className="mt-3 space-y-2">
            {top.map((r, i) => (
              <li key={`${r.rank}-${r.display_name}`} className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                <span className={`flex size-6 items-center justify-center rounded-full text-xs font-bold text-navy ${medal[i] ?? "bg-muted"}`}>{r.rank}</span>
                <UserAvatar src={null} name={r.display_name} className="size-8 text-xs" />
                <span className="min-w-0 truncate font-semibold">{r.display_name}{r.user_id === userId ? " (Sen)" : ""}{r.is_sample ? <span className="ml-1.5 rounded-full border border-border bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">Örnek</span> : null}</span>
                <span className="whitespace-nowrap font-bold">{formatMinutes(r.minutes)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Arenada bugün henüz kimse yok. İlk sen ol.</p>
        )}
      </section>
    </div>
  );
}
