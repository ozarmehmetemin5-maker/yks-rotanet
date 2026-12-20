import { useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ImagePlus, LogOut, Pencil, UserX } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchProfileByUsername, fetchQuestions, PAGE_SIZE, type ProfileItem } from "@/lib/data";
import { validateImage } from "@/lib/image-rules";
import { removeImages, uploadImage } from "@/lib/storage";
import { useAuth } from "@/hooks/use-auth";
import { useReactions, useToggleFollow } from "@/hooks/use-reactions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState, ErrorState, LoadingState, Pager, UserAvatar } from "@/components/common";
import { QuestionGrid } from "@/components/question-card";

export const Route = createFileRoute("/u/$username")({
  staticData: { sitemap: false },
  head: ({ params }) => ({
    meta: [
      { title: `@${params.username} – Rotanet` },
      { name: "description", content: `@${params.username} kullanıcısının Rotanet'te paylaştığı TYT ve AYT soruları.` },
      { property: "og:title", content: `@${params.username} – Rotanet` },
      { property: "og:description", content: `@${params.username} kullanıcısının paylaştığı sorular.` },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

function EditProfile({ profile }: { profile: ProfileItem }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState(profile.username);
  const [displayName, setDisplayName] = useState(profile.display_name ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(profile.avatarSrc);

  const save = useMutation({
    mutationFn: async () => {
      const uname = username.trim().toLowerCase();
      if (!/^[a-z0-9_.]{3,24}$/.test(uname)) throw new Error("Kullanıcı adı 3-24 karakter olmalı; küçük harf, rakam, nokta ve alt çizgi kullanılabilir.");
      let avatar = profile.avatar_url;
      let uploaded: string | null = null;
      if (file) {
        uploaded = await uploadImage(profile.id, "profil", file);
        avatar = uploaded;
      }
      const { error } = await supabase.from("profiles").update({ username: uname, display_name: displayName.trim() || null, bio: bio.trim() || null, avatar_url: avatar }).eq("id", profile.id);
      if (error) {
        if (uploaded) await removeImages([uploaded]);
        throw new Error(error.code === "23505" ? "Bu kullanıcı adı alınmış." : error.message);
      }
      if (uploaded && profile.avatar_url) await removeImages([profile.avatar_url]);
      return uname;
    },
    onSuccess: async (uname) => {
      toast.success("Profilin güncellendi.");
      setOpen(false);
      setFile(null);
      await qc.invalidateQueries();
      if (uname !== profile.username) await navigate({ to: "/u/$username", params: { username: uname }, replace: true });
    },
    onError: (e) => toast.error(e.message),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Pencil className="size-4" /> Profili düzenle
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Profili düzenle</DialogTitle>
          <DialogDescription>Profil bilgilerin herkese açık görünür.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="flex items-center gap-3">
            <UserAvatar src={preview} name={displayName || username} className="size-16 text-xl" />
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              aria-label="Profil fotoğrafı seç"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                const problem = validateImage(f);
                if (problem) {
                  toast.error(problem);
                  return;
                }
                setFile(f);
                setPreview(URL.createObjectURL(f));
              }}
            />
            <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <ImagePlus className="size-4" /> Fotoğraf seç
            </Button>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-username">Kullanıcı adı</Label>
            <Input id="p-username" value={username} onChange={(e) => setUsername(e.target.value)} maxLength={24} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-name">Görünen ad</Label>
            <Input id="p-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-bio">Biyografi</Label>
            <Textarea id="p-bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} rows={3} />
          </div>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Kaydediliyor…" : "Kaydet"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ProfilePage() {
  const { username } = Route.useParams();
  const { user, signOut } = useAuth();
  const reactions = useReactions();
  const follow = useToggleFollow();
  const [page, setPage] = useState(1);
  const profile = useQuery({ queryKey: ["profile", "username", username], queryFn: () => fetchProfileByUsername(username) });
  const pid = profile.data?.id;
  const questions = useQuery({
    queryKey: ["questions", "user", pid, page],
    queryFn: () => fetchQuestions({ userId: pid ?? "", page }),
    enabled: !!pid,
  });

  if (profile.isPending) return <LoadingState />;
  if (profile.isError) return <ErrorState message={profile.error.message} onRetry={() => void profile.refetch()} />;
  const p = profile.data;
  if (!p) return <EmptyState icon={UserX} title="Kullanıcı bulunamadı" text={`@${username} adında bir kullanıcı yok.`} />;
  const mine = p.id === user?.id;
  const following = reactions.data?.following.has(p.id) ?? false;

  return (
    <div>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
          <UserAvatar src={p.avatarSrc} name={p.display_name || p.username} className="size-20 text-2xl" />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-extrabold tracking-tight">{p.display_name || p.username}</h1>
            <p className="truncate text-sm text-muted-foreground">@{p.username}</p>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <span>
                <strong>{questions.data?.total ?? "–"}</strong> soru
              </span>
              <span>
                <strong>{p.follower_count}</strong> takipçi
              </span>
              <span>
                <strong>{p.following_count}</strong> takip
              </span>
            </p>
          </div>
        </div>
        {p.bio ? <p className="mt-4 whitespace-pre-wrap break-words text-sm">{p.bio}</p> : null}
        <div className="mt-4 flex flex-wrap gap-2">
          {mine ? (
            <>
              <EditProfile profile={p} />
              <Button asChild variant="outline" size="sm">
                <Link to="/arsiv">
                  <Archive className="size-4" /> Arşivim
                </Link>
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void signOut()}>
                <LogOut className="size-4" /> Çıkış yap
              </Button>
            </>
          ) : user ? (
            <Button size="sm" variant={following ? "outline" : "default"} disabled={follow.isPending} onClick={() => follow.mutate({ targetId: p.id, active: following })}>
              {following ? "Takiptesin" : "Takip et"}
            </Button>
          ) : (
            <Button asChild size="sm">
              <Link to="/auth">Takip etmek için giriş yap</Link>
            </Button>
          )}
        </div>
      </section>

      <h2 className="mb-3 mt-8 text-xl font-bold tracking-tight">Paylaşılan sorular</h2>
      {questions.isPending ? (
        <LoadingState />
      ) : questions.isError ? (
        <ErrorState message={questions.error.message} onRetry={() => void questions.refetch()} />
      ) : questions.data.items.length === 0 ? (
        <EmptyState
          icon={ImagePlus}
          title="Henüz soru paylaşılmamış"
          text={mine ? "İlk sorunu paylaşarak başlayabilirsin." : "Bu kullanıcı henüz soru paylaşmadı."}
          {...(mine
            ? {
                action: (
                  <Button asChild size="sm">
                    <Link to="/paylas">Soru paylaş</Link>
                  </Button>
                ),
              }
            : {})}
        />
      ) : (
        <>
          <QuestionGrid items={questions.data.items} />
          <Pager page={page} total={questions.data.total} pageSize={PAGE_SIZE} onPage={setPage} />
        </>
      )}
    </div>
  );
}
