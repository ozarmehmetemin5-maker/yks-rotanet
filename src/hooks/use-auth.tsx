import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { fetchProfileById, fetchRoles, type ProfileItem } from "@/lib/data";
import { shouldDropSession } from "@/lib/remember";

type AuthValue = {
  user: User | null;
  loading: boolean;
  profile: ProfileItem | null;
  isAdmin: boolean;
  /** Administrator or a coach the administrator authorised; cosmetic, the database decides. */
  isCoach: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    // "Beni Hatırla" was left unticked and the browser was reopened: close that session on this device.
    if (shouldDropSession()) void supabase.auth.signOut({ scope: "local" });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setUser((prev) => (prev?.id === session?.user.id ? prev : (session?.user ?? null)));
      setLoading(false);
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      // Deferred: Supabase holds its auth lock while this callback runs.
      setTimeout(() => {
        void router.invalidate();
        if (event !== "SIGNED_OUT") void queryClient.invalidateQueries();
      }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, [router, queryClient]);

  const userId = user?.id;
  const profileQuery = useQuery({
    queryKey: ["profile", "id", userId],
    queryFn: () => fetchProfileById(userId ?? ""),
    enabled: !!userId,
  });
  const rolesQuery = useQuery({ queryKey: ["roles", userId], queryFn: () => fetchRoles(userId ?? ""), enabled: !!userId });
  const roles = rolesQuery.data;

  const value = useMemo<AuthValue>(
    () => ({
      user,
      loading,
      profile: user ? (profileQuery.data ?? null) : null,
      isAdmin: !!user && !!roles?.includes("admin"),
      isCoach: !!user && !!roles && (roles.includes("admin") || roles.includes("coach")),
      signOut: async () => {
        await queryClient.cancelQueries();
        queryClient.clear();
        await supabase.auth.signOut();
        await navigate({ to: "/auth", replace: true });
      },
    }),
    [user, loading, profileQuery.data, roles, queryClient, navigate],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
