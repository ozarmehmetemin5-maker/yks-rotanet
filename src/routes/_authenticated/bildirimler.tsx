import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { signPaths } from "@/lib/storage";
import { timeAgo } from "@/lib/constants";
import { badgeName } from "@/lib/progress";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState, UserAvatar } from "@/components/common";

export const Route = createFileRoute("/_authenticated/bildirimler")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Bildirimler – Rotanet" },
      { name: "description", content: "Sorularına gelen beğeniler, yorumlar, çözümler ve yeni takipçilerin." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Bildirimler – Rotanet" },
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
  detail: string | null;
  actor: { username: string; avatar_url: string | null } | null;
  question: { title: string } | null;
};

const TEXT: Record<string, string> = {
  like: "sorunu beğendi",
  comment: "soruna yorum yaptı",
  solution: "soruna çözüm ekledi",
  follow: "seni takip etmeye başladı",
  accepted: "cevabını en iyi çözüm seçti (+15 puan)",
  message: "sohbette mesajına cevap yazdı",
  invite: "davetinle katıldı ve ilk sorusunu çözdü (+25 puan)",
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
        .select("id,type,read,created_at,question_id,detail,actor:profiles!notifications_actor_id_fkey(username,avatar_url),question:questions(title)")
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
          <EmptyState icon={Bell} title="Henüz bildirimin yok" text="Soruna cevap geldiğinde, çözümün seçildiğinde ya da rozet kazandığında burada görürsün." />
        ) : (
          <ul className="space-y-2">
            {list.data.map((r) => {
              const body = (
                <span className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
                  {r.type === "badge" ? <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground"><Award className="size-5" aria-hidden="true" /></span> : <UserAvatar src={r.avatarSrc} name={r.actor?.username ?? "?"} />}
                  <span className="min-w-0">
                    <span className="block text-sm">
                      {r.type === "badge" ? (
                        <><strong>Yeni rozet kazandın:</strong> {badgeName(r.detail ?? "")}</>
                      ) : (
                        <><strong>{r.actor ? `@${r.actor.username}` : "Bir kullanıcı"}</strong> {TEXT[r.type] ?? "bir işlem yaptı"}</>
                      )}
                      {r.question ? <span className="text-muted-foreground">: {r.question.title}</span> : r.type === "message" && r.detail ? <span className="text-muted-foreground">: {r.detail}</span> : null}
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
                  ) : r.type === "badge" ? (
                    <Link to="/profil" className={cls}>
                      {body}
                    </Link>
                  ) : r.type === "message" ? (
                    <Link to="/sohbet" className={cls}>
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
