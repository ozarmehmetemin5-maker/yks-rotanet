import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchReactions, type Reactions } from "@/lib/data";
import { useAuth } from "./use-auth";

export function useReactions() {
  const { user } = useAuth();
  const id = user?.id;
  return useQuery({ queryKey: ["reactions", id], queryFn: () => fetchReactions(id ?? ""), enabled: !!id });
}

type CountField = "like_count" | "bookmark_count";

/** Adjusts one question's counter wherever it sits in cached lists and details; other cached shapes pass through untouched. */
export function patchQuestionCount(data: unknown, questionId: string, field: CountField, delta: number): unknown {
  if (Array.isArray(data)) return data.map((x) => patchQuestionCount(x, questionId, field, delta));
  if (!data || typeof data !== "object") return data;
  const row = data as Record<string, unknown>;
  if (Array.isArray(row["items"])) return { ...row, items: patchQuestionCount(row["items"], questionId, field, delta) };
  const count = row[field];
  if (row["id"] === questionId && typeof count === "number") return { ...row, [field]: Math.max(0, count + delta) };
  return data;
}

const refreshQuestions = (qc: QueryClient) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: ["reactions"] }),
    qc.invalidateQueries({ queryKey: ["questions"] }),
    qc.invalidateQueries({ queryKey: ["question"] }),
    qc.invalidateQueries({ queryKey: ["archive"] }),
  ]);

/** Like and save show at once; the database stays the judge, so a failed write is rolled back by a refresh. */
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
    onMutate: async ({ questionId, active }) => {
      if (!user) return;
      await qc.cancelQueries({ queryKey: ["reactions"] });
      qc.setQueryData<Reactions>(["reactions", user.id], (old) => {
        if (!old) return old;
        const next = new Set(old[table]);
        if (active) next.delete(questionId);
        else next.add(questionId);
        return { ...old, [table]: next };
      });
      const field: CountField = table === "likes" ? "like_count" : "bookmark_count";
      for (const key of ["questions", "question", "archive"]) qc.setQueriesData({ queryKey: [key] }, (old: unknown) => patchQuestionCount(old, questionId, field, active ? -1 : 1));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "İşlem başarısız oldu."),
    // Not awaited: the button is free again as soon as the write returns; the refresh confirms or rolls back.
    onSettled: () => void refreshQuestions(qc),
  });
}

export function useToggleFollow() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["reactions"] }),
      qc.invalidateQueries({ queryKey: ["profile"] }),
      qc.invalidateQueries({ queryKey: ["profiles"] }),
    ]);
  return useMutation({
    mutationFn: async ({ targetId, active }: { targetId: string; active: boolean }) => {
      if (!user) throw new Error("Takip etmek için giriş yapmalısın.");
      const res = active
        ? await supabase.from("follows").delete().eq("follower_id", user.id).eq("following_id", targetId)
        : await supabase.from("follows").insert({ follower_id: user.id, following_id: targetId });
      if (res.error) throw new Error(res.error.message);
    },
    onMutate: async ({ targetId, active }) => {
      if (!user) return;
      await qc.cancelQueries({ queryKey: ["reactions"] });
      qc.setQueryData<Reactions>(["reactions", user.id], (old) => {
        if (!old) return old;
        const following = new Set(old.following);
        if (active) following.delete(targetId);
        else following.add(targetId);
        return { ...old, following };
      });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "İşlem başarısız oldu."),
    onSettled: () => void refresh(),
  });
}
