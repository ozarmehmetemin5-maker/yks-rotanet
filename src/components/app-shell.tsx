import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell, Bookmark, ClipboardList, Compass, Home, Moon, Plus, Search, Shapes, Shield, Sun, User as UserIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Logo, UserAvatar } from "./common";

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

export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading, profile, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [term, setTerm] = useState("");
  const unread = useUnreadCount(user?.id);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = term.trim();
    void navigate({ to: "/kesfet", search: q ? { q } : {} });
  };

  const navItem = "flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-muted-foreground data-[status=active]:text-primary";

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-card/85 backdrop-blur-md">
        <div className="mx-auto grid h-16 w-full max-w-6xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4">
          <Link to="/" className="flex items-center gap-2">
            <Logo className="size-8" />
            <span className="text-lg font-extrabold tracking-tight">SoruKampüs</span>
          </Link>
          <form onSubmit={onSearch} role="search" className="hidden min-w-0 justify-self-center md:block md:w-full md:max-w-md">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Soru başlığı ara…" aria-label="Soru ara" className="rounded-full pl-9" />
            </div>
          </form>
          <div className="col-start-3 flex items-center gap-1">
            <nav className="hidden items-center gap-1 md:flex">
              <Button asChild variant="ghost" size="sm">
                <Link to="/kesfet">Keşfet</Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link to="/atolye">Atölye</Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link to="/deneme">Denemeler</Link>
              </Button>
              <Button asChild size="sm">
                <Link to="/paylas">
                  <Plus className="size-4" /> Soru paylaş
                </Link>
              </Button>
            </nav>
            {isAdmin ? (
              <Button asChild variant="ghost" size="icon" aria-label="Yönetim paneli">
                <Link to="/yonetim">
                  <Shield className="size-5" />
                </Link>
              </Button>
            ) : null}
            {user ? (
              <Button asChild variant="ghost" size="icon" aria-label="Deneme takibi" className="md:hidden">
                <Link to="/deneme">
                  <ClipboardList className="size-5" />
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
              <Link to="/u/$username" params={{ username: profile.username }} aria-label="Profilim" className="hidden md:block">
                <UserAvatar src={profile.avatarSrc} name={profile.display_name || profile.username} />
              </Link>
            ) : !user ? (
              <Button asChild variant="outline" size="sm">
                <Link to="/auth">Giriş yap</Link>
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 md:pb-12 md:pt-8">{children}</main>

      <nav aria-label="Alt menü" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-lg items-end px-1 pb-[env(safe-area-inset-bottom)]">
          <Link to="/" className={navItem} activeOptions={{ exact: true }}>
            <Home className="size-5" /> Ana sayfa
          </Link>
          <Link to="/kesfet" className={navItem}>
            <Compass className="size-5" /> Keşfet
          </Link>
          <Link to="/paylas" aria-label="Soru paylaş" className="flex flex-1 flex-col items-center pb-2">
            <span className="-mt-5 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-card ring-4 ring-background">
              <Plus className="size-6" />
            </span>
          </Link>
          <Link to="/atolye" className={navItem}>
            <Shapes className="size-5" /> Atölye
          </Link>
          <Link to="/arsiv" className={navItem}>
            <Bookmark className="size-5" /> Arşivim
          </Link>
          {profile ? (
            <Link to="/u/$username" params={{ username: profile.username }} className={navItem}>
              <UserIcon className="size-5" /> Profilim
            </Link>
          ) : (
            <Link to="/auth" className={navItem}>
              <UserIcon className="size-5" /> Profilim
            </Link>
          )}
        </div>
      </nav>
    </div>
  );
}
