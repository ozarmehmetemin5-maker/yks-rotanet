import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell, Bookmark, Compass, GraduationCap, Home, LineChart, Menu, MessagesSquare, Moon, Plus, Search, Shapes, Shield, Sun, Trophy, User as UserIcon, type LucideIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { packageAllows, packageName, type PackageArea } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Logo, UserAvatar } from "./common";
import { PackageWelcome } from "./package-picker";
import { PointsFloat } from "./points-float";
import { GrowthEffects, Onboarding } from "./growth";
import { JoinDialog } from "./join-dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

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

type NavTo = "/" | "/kesfet" | "/sohbet" | "/arena" | "/deneme" | "/koc" | "/atolye" | "/arsiv" | "/profil";
type NavItem = { to: NavTo; label: string; short: string; icon: LucideIcon; area?: PackageArea; coach?: boolean; extra?: boolean };

/** The menu order the owner asked for, then the extras. */
const NAV: NavItem[] = [
  { to: "/", label: "Ana Sayfa", short: "Ana Sayfa", icon: Home },
  { to: "/kesfet", label: "Sorular", short: "Sorular", icon: Compass, area: "sorular" },
  { to: "/sohbet", label: "Rotanet Sohbet", short: "Sohbet", icon: MessagesSquare, area: "sohbet" },
  { to: "/arena", label: "Çalışma Arenası", short: "Arena", icon: Trophy },
  { to: "/deneme", label: "Öğrenci Takip", short: "Takip", icon: LineChart, area: "takip" },
  { to: "/koc", label: "Koç Paneli", short: "Koç", icon: GraduationCap, coach: true },
  { to: "/atolye", label: "Görsel Atölye", short: "Atölye", icon: Shapes, area: "sorular", extra: true },
  { to: "/arsiv", label: "Arşivim", short: "Arşivim", icon: Bookmark, area: "sorular", extra: true },
  { to: "/profil", label: "Profil ve ayarlar", short: "Profil", icon: UserIcon, extra: true },
];

const FOOTER = [
  { to: "/hakkimizda", label: "Hakkımızda" },
  { to: "/kurallar", label: "Topluluk Kuralları" },
  { to: "/gizlilik", label: "Gizlilik / KVKK" },
  { to: "/iletisim", label: "İletişim" },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading, profile, isAdmin, isCoach } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [term, setTerm] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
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

  const side = "flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[status=active]:bg-sidebar-accent data-[status=active]:font-semibold data-[status=active]:text-sidebar-primary";
  const bottom = "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground transition-colors data-[status=active]:font-semibold data-[status=active]:text-primary";
  const sheetLink = "flex min-h-12 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-accent data-[status=active]:bg-accent data-[status=active]:font-semibold data-[status=active]:text-primary";
  const sideLink = (n: NavItem) => (
    <Link key={n.to} to={n.to} className={side} activeOptions={{ exact: n.to === "/" }}>
      <n.icon className="size-[18px] shrink-0" />
      <span className="truncate">{n.label}</span>
    </Link>
  );
  const canShare = packageAllows(pkg, "sorular");
  // Phone bottom bar: Ana Sayfa, Sorular, [Soru paylaş], Arena, Takip, Profil. Everything else is in the Menü sheet.
  const tab = (to: NavTo) => items.find((n) => n.to === to);
  const leftTabs = [tab("/"), tab("/kesfet")].filter((n) => !!n);
  const rightTabs = [tab("/arena"), tab("/deneme"), tab("/profil")].filter((n) => !!n);
  const bottomLink = (n: NavItem) =>
    n.to === "/profil" && !user ? (
      <Link key={n.to} to="/auth" className={bottom}>
        <n.icon className="size-5" /> Giriş
      </Link>
    ) : (
      <Link key={n.to} to={n.to} className={bottom} activeOptions={{ exact: n.to === "/" }}>
        <n.icon className="size-5" /> {n.short}
      </Link>
    );

  return (
    <div className="min-h-screen bg-background">
      <a href="#icerik" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[80] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground">İçeriğe geç</a>
      <aside aria-label="Ana menü" className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex">
        <Link to="/" className="flex h-16 shrink-0 items-center px-5">
          <Logo variant="horizontal" dark className="w-40" />
        </Link>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
          {main.map(sideLink)}
          {extra.length ? <p className="px-3 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-widest text-sidebar-foreground/45">Diğer</p> : null}
          {extra.map(sideLink)}
          {isAdmin ? (
            <Link to="/yonetim" className={side}>
              <Shield className="size-[18px] shrink-0" /> <span className="truncate">Yönetim paneli</span>
            </Link>
          ) : null}
        </nav>
        <div className="shrink-0 border-t border-sidebar-border p-3">
          {canShare ? (
            <Link to="/paylas" className="flex h-11 items-center justify-center gap-2 rounded-lg bg-sidebar-primary text-sm font-bold text-sidebar-primary-foreground transition-transform active:scale-[0.97]">
              <Plus className="size-4" /> Soru paylaş
            </Link>
          ) : null}
          {user && profile ? (
            <Link to="/profil" className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5 rounded-lg p-2 transition-colors hover:bg-sidebar-accent">
              <UserAvatar src={profile.avatarSrc} name={profile.display_name || profile.username} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-sidebar-accent-foreground">{profile.display_name || profile.username}</span>
                <span className="block truncate text-xs text-sidebar-foreground/60">{isAdmin ? "Yönetici" : isCoach ? "Koç" : packageName(profile.package)}</span>
              </span>
            </Link>
          ) : null}
        </div>
      </aside>

      <div className="flex min-h-screen flex-col lg:pl-60">
        <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-md">
          <div className="mx-auto grid h-14 w-full max-w-5xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 lg:h-16">
            <Link to="/" className="flex items-center gap-2 lg:hidden">
              <Logo className="size-9 sm:hidden" />
              <Logo variant="horizontal" className="hidden w-36 sm:block" />
            </Link>
            <form onSubmit={onSearch} role="search" className="col-start-2 hidden min-w-0 md:block md:w-full md:max-w-md lg:col-span-2 lg:col-start-1">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Soru başlığı ara…" aria-label="Soru ara" className="pl-9" />
              </div>
            </form>
            <div className="col-start-3 flex items-center">
              {user ? (
                <Button asChild variant="ghost" size="icon" aria-label="Bildirimler" className="relative">
                  <Link to="/bildirimler">
                    <Bell className="size-5" />
                    {unread.data ? <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-like md:right-1.5 md:top-1.5" /> : null}
                  </Link>
                </Button>
              ) : null}
              <ThemeToggle />
              {loading ? (
                <span className="skeleton ml-1 size-9 rounded-full" />
              ) : !user ? (
                <Button asChild size="sm" className="ml-1">
                  <Link to="/auth">Giriş yap</Link>
                </Button>
              ) : null}
              <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Menü" className="lg:hidden">
                    <Menu className="size-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-[85vw] max-w-xs overflow-y-auto p-4">
                  <SheetHeader className="text-left">
                    <SheetTitle>Menü</SheetTitle>
                    <SheetDescription>{profile ? (isAdmin ? "Yönetici" : isCoach ? "Koç" : packageName(profile.package)) : "Rotanet’in bütün bölümleri"}</SheetDescription>
                  </SheetHeader>
                  <nav aria-label="Bütün bölümler" className="mt-4 space-y-0.5">
                    {items.map((n) => (
                      <Link key={n.to} to={n.to === "/profil" && !user ? "/auth" : n.to} className={sheetLink} activeOptions={{ exact: n.to === "/" }} onClick={() => setMenuOpen(false)}>
                        <n.icon className="size-5 shrink-0 text-muted-foreground" /> {n.to === "/profil" && !user ? "Giriş yap" : n.label}
                      </Link>
                    ))}
                    {isAdmin ? (
                      <Link to="/yonetim" className={sheetLink} onClick={() => setMenuOpen(false)}>
                        <Shield className="size-5 shrink-0 text-muted-foreground" /> Yönetim paneli
                      </Link>
                    ) : null}
                  </nav>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </header>

        <main id="icerik" key={pathname} className="animate-fade-up mx-auto w-full max-w-5xl flex-1 px-4 pb-10 pt-5 lg:pt-8">{children}</main>

        <footer className="border-t border-border pb-28 lg:pb-0">
          <div className="mx-auto grid w-full max-w-5xl gap-3 px-4 py-6 text-sm text-muted-foreground sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <nav aria-label="Alt bilgi" className="flex flex-wrap gap-x-5">
              {FOOTER.map((f) => (
                <Link key={f.to} to={f.to} className="inline-flex min-h-11 items-center hover:text-foreground hover:underline">{f.label}</Link>
              ))}
            </nav>
            <p>© {new Date().getFullYear()} Rotanet</p>
          </div>
        </footer>
      </div>

      <nav aria-label="Alt menü" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-lg items-stretch px-1 pb-[env(safe-area-inset-bottom)]">
          {leftTabs.map(bottomLink)}
          {canShare ? (
            <div className="flex w-16 shrink-0 justify-center">
              <Link to={user ? "/paylas" : "/auth"} aria-label="Soru paylaş" className="-mt-5 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-glow ring-4 ring-background transition-transform active:scale-95">
                <Plus className="size-6" />
              </Link>
            </div>
          ) : null}
          {rightTabs.map(bottomLink)}
        </div>
      </nav>

      <PointsFloat />
      <GrowthEffects />
      <JoinDialog />
      {user && profile && profile.package !== null && !profile.onboarded_at ? <Onboarding profile={profile} /> : null}
      {user && profile && profile.package === null ? <PackageWelcome userId={user.id} /> : null}
    </div>
  );
}
