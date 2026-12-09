import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { fetchProfileById, type ProfileItem } from "@/lib/data";

type AuthValue = {
  user: User | null;
  loading: boolean;
  profile: ProfileItem | null;
  isAdmin: boolean;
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
  const adminQuery = useQuery({
    queryKey: ["is-admin", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId ?? "").eq("role", "admin");
      if (error) throw new Error(error.message);
      return data.length > 0;
    },
    enabled: !!userId,
  });

  const value = useMemo<AuthValue>(
    () => ({
      user,
      loading,
      profile: user ? (profileQuery.data ?? null) : null,
      isAdmin: user ? adminQuery.data === true : false,
      signOut: async () => {
        await queryClient.cancelQueries();
        queryClient.clear();
        await supabase.auth.signOut();
        await navigate({ to: "/auth", replace: true });
      },
    }),
    [user, loading, profileQuery.data, adminQuery.data, queryClient, navigate],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
