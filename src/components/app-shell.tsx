import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell, Bookmark, Compass, GraduationCap, Home, LineChart, MessagesSquare, Moon, Plus, Search, Shapes, Shield, Sun, Timer, Trophy, User as UserIcon, type LucideIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { packageAllows, packageName, type PackageArea } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Logo, UserAvatar } from "./common";
import { PackageWelcome } from "./package-picker";

function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("sk-theme", next ? "dark" : "light");
    } catch {
      /* storage unavailable */
    }
  };
  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label={dark ? "Açık temaya geç" : "Koyu temaya geç"}>
      {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </Button>
  );
}

function useUnreadCount(userId: string | undefined) {
  return useQuery({
    queryKey: ["notifications", "unread", userId],
    queryFn: async () => {
      const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId ?? "").eq("read", false);
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
    enabled: !!userId,
  });
}

type NavTo = "/" | "/kesfet" | "/sohbet" | "/arena" | "/odak" | "/deneme" | "/koc" | "/atolye" | "/arsiv" | "/profil";
type NavItem = { to: NavTo; label: string; short: string; icon: LucideIcon; area?: PackageArea; coach?: boolean; extra?: boolean };

/** The menu order the owner asked for, then the extras. */
const NAV: NavItem[] = [
  { to: "/", label: "Ana Sayfa", short: "Ana Sayfa", icon: Home },
  { to: "/kesfet", label: "Sorular", short: "Sorular", icon: Compass, area: "sorular" },
  { to: "/sohbet", label: "Kampüs Sohbeti", short: "Sohbet", icon: MessagesSquare, area: "sohbet" },
  { to: "/arena", label: "Çalışma Arenası", short: "Arena", icon: Trophy },
  { to: "/odak", label: "Odak Modu", short: "Odak", icon: Timer },
  { to: "/deneme", label: "Öğrenci Takip", short: "Takip", icon: LineChart, area: "takip" },
  { to: "/koc", label: "Koç Paneli", short: "Koç", icon: GraduationCap, coach: true },
  { to: "/atolye", label: "Görsel Atölye", short: "Atölye", icon: Shapes, area: "sorular", extra: true },
  { to: "/arsiv", label: "Arşivim", short: "Arşivim", icon: Bookmark, area: "sorular", extra: true },
  { to: "/profil", label: "Profil ve ayarlar", short: "Profil", icon: UserIcon, extra: true },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading, profile, isAdmin, isCoach } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [term, setTerm] = useState("");
  const unread = useUnreadCount(user?.id);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = term.trim();
    void navigate({ to: "/kesfet", search: q ? { q } : {} });
  };

  // Staff see every area; a student's package only decides which menu entries show.
  const pkg = isCoach ? null : (profile?.package ?? null);
  const items = NAV.filter((n) => (n.coach ? isCoach : !n.area || packageAllows(pkg, n.area)));
  const main = items.filter((n) => !n.extra), extra = items.filter((n) => n.extra);

  const side = "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[status=active]:bg-sidebar-primary data-[status=active]:text-sidebar-primary-foreground data-[status=active]:shadow-glow";
  const bottom = "flex w-[4.4rem] shrink-0 flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-medium text-muted-foreground transition-colors data-[status=active]:text-primary";
  const sideLink = (n: NavItem) => (
    <Link key={n.to} to={n.to} className={side} activeOptions={{ exact: n.to === "/" }}>
      <n.icon className="size-5 shrink-0 transition-transform group-hover:scale-110" />
      <span className="truncate">{n.label}</span>
    </Link>
  );

  return (
    <div className="min-h-screen bg-background">
      <aside aria-label="Ana menü" className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-sidebar text-sidebar-foreground lg:flex">
        <Link to="/" className="flex h-16 shrink-0 items-center gap-2.5 px-5">
          <Logo className="size-9" />
          <span className="text-lg font-extrabold tracking-tight text-sidebar-accent-foreground">SoruKampüs</span>
        </Link>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {main.map(sideLink)}
          {extra.length ? <p className="px-3 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-widest text-sidebar-foreground/50">Diğer</p> : null}
          {extra.map(sideLink)}
          {isAdmin ? (
            <Link to="/yonetim" className={side}>
              <Shield className="size-5 shrink-0" /> <span className="truncate">Yönetim paneli</span>
            </Link>
          ) : null}
        </nav>
        <div className="shrink-0 border-t border-sidebar-border p-3">
          {packageAllows(pkg, "sorular") ? (
            <Link to="/paylas" className="bg-brand flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold text-primary-foreground shadow-glow transition-transform active:scale-[0.97]">
              <Plus className="size-4" /> Soru paylaş
            </Link>
          ) : null}
          {user && profile ? (
            <Link to="/profil" className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5 rounded-xl p-2 transition-colors hover:bg-sidebar-accent">
              <UserAvatar src={profile.avatarSrc} name={profile.display_name || profile.username} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-sidebar-accent-foreground">{profile.display_name || profile.username}</span>
                <span className="block truncate text-xs text-sidebar-foreground/60">{isAdmin ? "Yönetici" : isCoach ? "Koç" : packageName(profile.package)}</span>
              </span>
            </Link>
          ) : null}
        </div>
      </aside>

      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-border/70 bg-card/85 backdrop-blur-md">
          <div className="mx-auto grid h-16 w-full max-w-6xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4">
            <Link to="/" className="flex items-center gap-2 lg:hidden">
              <Logo className="size-8" />
              <span className="text-lg font-extrabold tracking-tight">SoruKampüs</span>
            </Link>
            <form onSubmit={onSearch} role="search" className="col-start-2 hidden min-w-0 md:block md:w-full md:max-w-md lg:col-start-1 lg:col-span-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Soru başlığı ara…" aria-label="Soru ara" className="rounded-full pl-9" />
              </div>
            </form>
            <div className="col-start-3 flex items-center gap-1">
              {user && packageAllows(pkg, "sorular") ? (
                <Button asChild variant="ghost" size="icon" aria-label="Soru paylaş" className="lg:hidden">
                  <Link to="/paylas">
                    <Plus className="size-5" />
                  </Link>
                </Button>
              ) : null}
              {isAdmin ? (
                <Button asChild variant="ghost" size="icon" aria-label="Yönetim paneli" className="lg:hidden">
                  <Link to="/yonetim">
                    <Shield className="size-5" />
                  </Link>
                </Button>
              ) : null}
              {user ? (
                <Button asChild variant="ghost" size="icon" aria-label="Bildirimler" className="relative">
                  <Link to="/bildirimler">
                    <Bell className="size-5" />
                    {unread.data ? <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-like" /> : null}
                  </Link>
                </Button>
              ) : null}
              <ThemeToggle />
              {loading ? (
                <span className="size-9 rounded-full bg-muted" />
              ) : user && profile ? (
                <Link to="/profil" aria-label="Profilim" className="hidden md:block lg:hidden">
                  <UserAvatar src={profile.avatarSrc} name={profile.display_name || profile.username} />
                </Link>
              ) : !user ? (
                <Button asChild size="sm">
                  <Link to="/auth">Giriş yap</Link>
                </Button>
              ) : null}
            </div>
          </div>
        </header>

        <main key={pathname} className="animate-fade-up mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 lg:pb-12 lg:pt-8">{children}</main>
      </div>

      <nav aria-label="Alt menü" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur lg:hidden">
        <div className="no-scrollbar flex overflow-x-auto px-2 pb-[env(safe-area-inset-bottom)]">
          {items.map((n) =>
            n.to === "/profil" && !user ? (
              <Link key={n.to} to="/auth" className={bottom}>
                <n.icon className="size-5" /> Giriş
              </Link>
            ) : (
              <Link key={n.to} to={n.to} className={bottom} activeOptions={{ exact: n.to === "/" }}>
                <n.icon className="size-5" /> {n.short}
              </Link>
            ),
          )}
        </div>
      </nav>

      {user && profile && profile.package === null ? <PackageWelcome userId={user.id} /> : null}
    </div>
  );
}
