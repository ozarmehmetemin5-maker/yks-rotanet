import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchReactions } from "@/lib/data";
import { useAuth } from "./use-auth";

export function useReactions() {
  const { user } = useAuth();
  const id = user?.id;
  return useQuery({ queryKey: ["reactions", id], queryFn: () => fetchReactions(id ?? ""), enabled: !!id });
}

export function useToggleReaction(table: "likes" | "bookmarks") {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ questionId, active }: { questionId: string; active: boolean }) => {
      if (!user) throw new Error("Bu işlem için giriş yapmalısın.");
      const res = active
        ? await supabase.from(table).delete().eq("user_id", user.id).eq("question_id", questionId)
        : await supabase.from(table).insert({ user_id: user.id, question_id: questionId });
      if (res.error) throw new Error(res.error.message);
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["reactions"] }),
        qc.invalidateQueries({ queryKey: ["questions"] }),
        qc.invalidateQueries({ queryKey: ["question"] }),
        qc.invalidateQueries({ queryKey: ["archive"] }),
      ]);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "İşlem başarısız oldu."),
  });
}

export function useToggleFollow() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ targetId, active }: { targetId: string; active: boolean }) => {
      if (!user) throw new Error("Takip etmek için giriş yapmalısın.");
      const res = active
        ? await supabase.from("follows").delete().eq("follower_id", user.id).eq("following_id", targetId)
        : await supabase.from("follows").insert({ follower_id: user.id, following_id: targetId });
      if (res.error) throw new Error(res.error.message);
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["reactions"] }),
        qc.invalidateQueries({ queryKey: ["profile"] }),
        qc.invalidateQueries({ queryKey: ["profiles"] }),
      ]);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "İşlem başarısız oldu."),
  });
}
