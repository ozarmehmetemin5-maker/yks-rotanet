import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { signPaths } from "@/lib/storage";
import { timeAgo } from "@/lib/constants";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState, UserAvatar } from "@/components/common";

export const Route = createFileRoute("/_authenticated/bildirimler")({
  head: () => ({
    meta: [
      { title: "Bildirimler – SoruKampüs" },
      { name: "description", content: "Sorularına gelen beğeniler, yorumlar, çözümler ve yeni takipçilerin." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Bildirimler – SoruKampüs" },
      { property: "og:description", content: "Sorularına gelen beğeniler, yorumlar ve çözümler." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NotificationsPage,
});

type Row = {
  id: string;
  type: string;
  read: boolean;
  created_at: string;
  question_id: string | null;
  actor: { username: string; avatar_url: string | null } | null;
  question: { title: string } | null;
};

const TEXT: Record<string, string> = {
  like: "sorunu beğendi",
  comment: "soruna yorum yaptı",
  solution: "soruna çözüm ekledi",
  follow: "seni takip etmeye başladı",
};

function NotificationsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const uid = user?.id;
  const list = useQuery({
    queryKey: ["notifications", "list", uid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("id,type,read,created_at,question_id,actor:profiles!notifications_actor_id_fkey(username,avatar_url),question:questions(title)")
        .eq("user_id", uid ?? "")
        .order("created_at", { ascending: false })
        .limit(60);
      if (error) throw new Error(error.message);
      const rows = data as unknown as Row[];
      const urls = await signPaths(rows.map((r) => r.actor?.avatar_url));
      return rows.map((r) => ({ ...r, avatarSrc: r.actor?.avatar_url ? (urls.get(r.actor.avatar_url) ?? null) : null }));
    },
    enabled: !!uid,
  });
  const markAll = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("notifications").update({ read: true }).eq("user_id", uid ?? "").eq("read", false);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  return (
    <div className="mx-auto max-w-2xl">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">Bildirimler</h1>
        {list.data?.some((r) => !r.read) ? (
          <Button variant="outline" size="sm" disabled={markAll.isPending} onClick={() => markAll.mutate()}>
            Tümünü okundu yap
          </Button>
        ) : null}
      </div>
      <div className="mt-5">
        {list.isPending ? (
          <LoadingState />
        ) : list.isError ? (
          <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />
        ) : list.data.length === 0 ? (
          <EmptyState icon={Bell} title="Henüz bildirimin yok" text="Soruların beğenildiğinde, yorum ya da çözüm aldığında burada görürsün." />
        ) : (
          <ul className="space-y-2">
            {list.data.map((r) => {
              const body = (
                <span className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
                  <UserAvatar src={r.avatarSrc} name={r.actor?.username ?? "?"} />
                  <span className="min-w-0">
                    <span className="block text-sm">
                      <strong>@{r.actor?.username ?? "kullanıcı"}</strong> {TEXT[r.type] ?? "bir işlem yaptı"}
                      {r.question ? <span className="text-muted-foreground">: {r.question.title}</span> : null}
                    </span>
                    <span className="block text-xs text-muted-foreground">{timeAgo(r.created_at)}</span>
                  </span>
                </span>
              );
              const cls = `block rounded-xl border p-3 ${r.read ? "border-border bg-card" : "border-primary/40 bg-accent"}`;
              return (
                <li key={r.id}>
                  {r.question_id ? (
                    <Link to="/soru/$id" params={{ id: r.question_id }} className={cls}>
                      {body}
                    </Link>
                  ) : r.actor ? (
                    <Link to="/u/$username" params={{ username: r.actor.username }} className={cls}>
                      {body}
                    </Link>
                  ) : (
                    <div className={cls}>{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
