import { lazy, Suspense, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, CheckCircle2, ChevronDown, FileDown, Flag, FolderPlus, Heart, ImageDown, Link2, MessageCircle, Pencil, Search, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { showPoints } from "@/components/points-float";
import { POINTS } from "@/lib/progress";
import { supabase } from "@/integrations/supabase/client";
import { fetchCollections, fetchComments, fetchQuestion, fetchSolutions, type CommentItem, type QuestionItem, type Solution } from "@/lib/data";
import { googleSearchUrl, subjectLabel, timeAgo } from "@/lib/constants";
import { buildImageFile, buildImagesZip, buildQuestionsPdf, slugify } from "@/lib/export";
import { removeImages, removeVideos } from "@/lib/storage";
import { useAuth } from "@/hooks/use-auth";
import { useReactions, useToggleFollow, useToggleReaction } from "@/hooks/use-reactions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { EmptyState, ErrorState, LoadingState, UserAvatar } from "@/components/common";
import { useConfirmation } from "@/components/confirmation";
import { OfficialBadge } from "@/components/official-badge";
import { DifficultyStars } from "@/components/difficulty-stars";
import { ExportButton } from "@/components/export-button";
import { MathText } from "@/components/math-text";
import { copyQuestionLink } from "@/components/question-card";
import { hasSolutionContent, newStep, saveSolution, SolutionEditor, type StepDraft } from "@/components/solution-editor";
import { emptyVideo, SolutionVideos, type VideoDraft } from "@/components/solution-video";
import { QuestionShareTools, QuestionVideo } from "@/components/growth";
import { QuestionSolutionVideo, QuestionVideoManager } from "@/components/question-solution-video";
import { askToJoin } from "@/components/join-dialog";
import { SITE_URL } from "@/lib/growth";

// Loaded only when a student opens the assistant, so the chat code stays off the first page load.
const QuestionAssistant = lazy(() => import("@/components/question-assistant"));

export const Route = createFileRoute("/soru/$id")({
  staticData: { sitemap: true },
  // Only feeds the share title; the page itself loads in the browser so owners can open their drafts.
  loader: async ({ params }) => {
    try {
      const { data } = await supabase.from("questions").select("title,description,exam_type,subject").eq("id", params.id).maybeSingle();
      return data;
    } catch {
      return null;
    }
  },
  head: ({ loaderData, params }) => {
    const url = `${SITE_URL}/soru/${params.id}`;
    const image = `${SITE_URL}/api/public/soru-gorsel/${params.id}`;
    const title = loaderData ? `${loaderData.title} – ${loaderData.exam_type} ${subjectLabel(loaderData.subject)} | Rotanet` : "Soru – Rotanet";
    const description = loaderData?.description?.slice(0, 155) || "Rotanet'te paylaşılan YKS sorusu ve çözümleri.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        // The picture of the question itself; the address answers only for published questions.
        ...(loaderData ? [{ property: "og:image", content: image }, { name: "twitter:image", content: image }] : [{ name: "robots", content: "noindex" }]),
      ],
      links: loaderData ? [{ rel: "canonical", href: url }] : [],
    };
  },
  component: QuestionPage,
  errorComponent: ({ error }) => <ErrorState message={error instanceof Error ? error.message : "Soru yüklenemedi."} />,
  notFoundComponent: () => <ErrorState message="Soru bulunamadı." />,
});

function ReportDialog({ questionId, commentId, trigger }: { questionId?: string; commentId?: string; trigger: React.ReactNode }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const send = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Bildirmek için giriş yapmalısın.");
      const { error } = await supabase.from("reports").insert({
        reporter_id: user.id,
        reason: reason.trim(),
        ...(questionId ? { question_id: questionId } : {}),
        ...(commentId ? { comment_id: commentId } : {}),
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Bildirimin yöneticilere iletildi.");
      setReason("");
      setOpen(false);
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>İçeriği bildir</DialogTitle>
          <DialogDescription>Bu içeriğin neden uygunsuz olduğunu kısaca yaz.</DialogDescription>
        </DialogHeader>
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Bildirme nedeni" maxLength={500} rows={4} />
        <DialogFooter>
          <Button disabled={reason.trim().length < 3 || send.isPending} onClick={() => send.mutate()}>
            Gönder
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CollectionDialog({ questionId }: { questionId: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const collections = useQuery({ queryKey: ["archive", "collections", user?.id], queryFn: () => fetchCollections(user?.id ?? ""), enabled: !!user && open });
  const toggle = useMutation({
    mutationFn: async ({ collectionId, active }: { collectionId: string; active: boolean }) => {
      const res = active
        ? await supabase.from("collection_questions").delete().eq("collection_id", collectionId).eq("question_id", questionId)
        : await supabase.from("collection_questions").insert({ collection_id: collectionId, question_id: questionId });
      if (res.error) throw new Error(res.error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["archive"] }),
    onError: (e) => toast.error(e.message),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <FolderPlus className="size-4" /> Koleksiyona ekle
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Koleksiyona ekle</DialogTitle>
          <DialogDescription>Koleksiyonlarını yalnızca sen görürsün.</DialogDescription>
        </DialogHeader>
        {collections.isPending ? (
          <LoadingState />
        ) : collections.isError ? (
          <ErrorState message={collections.error.message} />
        ) : collections.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Henüz koleksiyonun yok.{" "}
            <Link to="/arsiv" search={{ sekme: "koleksiyonlar" }} className="text-primary underline">
              Arşivinden yeni koleksiyon oluştur.
            </Link>
          </p>
        ) : (
          <ul className="space-y-2">
            {collections.data.map((c) => {
              const active = c.questionIds.includes(questionId);
              return (
                <li key={c.id}>
                  <label className="flex items-center gap-3 rounded-lg border border-border p-3 text-sm">
                    <input type="checkbox" className="size-4 accent-primary" checked={active} disabled={toggle.isPending} onChange={() => toggle.mutate({ collectionId: c.id, active })} />
                    <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                    <span className="text-xs text-muted-foreground">{c.questionIds.length} soru</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Solutions({ q }: { q: QuestionItem }) {
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const confirmation = useConfirmation();
  const [adding, setAdding] = useState(false);
  const [steps, setSteps] = useState<StepDraft[]>([newStep()]);
  const [video, setVideo] = useState<VideoDraft>(emptyVideo);
  const solutions = useQuery({ queryKey: ["question", q.id, "solutions"], queryFn: () => fetchSolutions(q.id), enabled: open });

  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ["question", q.id] }), qc.invalidateQueries({ queryKey: ["questions"] })]);
  const add = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Çözüm eklemek için giriş yapmalısın.");
      if (!hasSolutionContent(steps, video)) throw new Error("En az bir adım yaz, bir çözüm görseli ya da çözüm videosu ekle.");
      await saveSolution(user.id, q.id, steps, video);
    },
    onSuccess: async () => {
      toast.success("Çözümün eklendi.");
      showPoints(POINTS.solution);
      void qc.invalidateQueries({ queryKey: ["study", "progress"] });
      setSteps([newStep()]);
      setVideo(emptyVideo());
      setAdding(false);
      await refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (s: Solution) => {
      const { error } = await supabase.from("solutions").delete().eq("id", s.id);
      if (error) throw new Error(error.message);
      if (s.user_id === user?.id) {
        await removeImages(s.steps.flatMap((st) => (st.image_path ? [st.image_path] : [])));
        if (s.video_path) await removeVideos([s.video_path]);
      }
    },
    onSuccess: async () => {
      toast.success("Çözüm silindi.");
      await refresh();
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <section className="mt-6 rounded-2xl border border-border bg-card">
      {confirmation.dialog}
      <Collapsible open={open} onOpenChange={setOpen}>
        <div className="flex items-center justify-between gap-3 px-4 py-3.5">
          <h2 className="text-lg font-bold">Çözümler ({q.solution_count})</h2>
          <CollapsibleTrigger asChild><Button variant="outline" size="sm">{open ? "Çözümü gizle" : "Çözümü göster"}<ChevronDown className={`size-4 ${open ? "rotate-180" : ""}`} /></Button></CollapsibleTrigger>
        </div>
        <CollapsibleContent className="border-t border-border px-4 py-4">
          {solutions.isPending ? (
            <LoadingState />
          ) : solutions.isError ? (
            <ErrorState message={solutions.error.message} onRetry={() => void solutions.refetch()} />
          ) : solutions.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">Bu soruya henüz çözüm eklenmemiş.</p>
          ) : (
            <ul className="space-y-5">
              {solutions.data.map((s, si) => (
                <li key={s.id} className="rounded-xl border border-border bg-background p-3">
                  <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                    <div className="flex min-w-0 items-center gap-2 text-sm">
                      <UserAvatar src={s.author?.avatarSrc} name={s.author?.username ?? "?"} className="size-7 text-xs" />
                      <span className="truncate font-semibold">
                        Çözüm {si + 1} · @{s.author?.username ?? "kullanıcı"}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(s.created_at)}</span>
                    </div>
                    {s.user_id === user?.id || isAdmin ? (
                      <Button variant="ghost" size="icon" className="size-8" aria-label="Çözümü sil" disabled={remove.isPending} onClick={() => confirmation.ask({ title: "Çözüm silinsin mi?", description: "Bu çözüm, tüm adımları ve varsa videosu kalıcı olarak silinecek.", confirmLabel: "Evet, sil", danger: true, onConfirm: () => remove.mutateAsync(s) })}>
                        <Trash2 className="size-4" />
                      </Button>
                    ) : null}
                  </div>
                  {s.video_path || s.youtube_id ? (
                    <div className="mb-3">
                      <SolutionVideos videoPath={s.video_path} youtubeId={s.youtube_id} title={`Çözüm ${si + 1}`} />
                    </div>
                  ) : null}
                  <ol className="space-y-3">
                    {s.steps.map((st, i) => (
                      <li key={st.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                        <span className="flex size-6 items-center justify-center rounded-full bg-secondary text-xs font-bold text-secondary-foreground">{i + 1}</span>
                        <div className="min-w-0 space-y-2">
                          {st.content ? <MathText text={st.content} className="text-sm leading-relaxed" /> : null}
                          {st.imageUrl ? (
                            <div>
                              <img src={st.imageUrl} alt={`Çözüm ${si + 1}, ${i + 1}. adım görseli`} loading="lazy" className="max-h-[32rem] rounded-lg border border-border object-contain" />
                              {st.image_path ? (
                                <div className="mt-2">
                                  <ExportButton
                                    label="Çözüm görselini indir"
                                    variant="ghost"
                                    icon={<ImageDown className="size-4" />}
                                    build={() => buildImageFile(st.image_path ?? "", `${slugify(q.title)}-cozum-${si + 1}-adim-${i + 1}`)}
                                  />
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5">
            {!user ? (
              <Button type="button" variant="outline" onClick={() => askToJoin("Çözüm eklemek")}>Çözüm ekle</Button>
            ) : adding ? (
              <div>
                <h3 className="mb-2 text-sm font-semibold">Çözümünü adım adım ekle</h3>
                <SolutionEditor steps={steps} onChange={setSteps} video={video} onVideoChange={setVideo} />
                <div className="mt-4 flex gap-2">
                  <Button disabled={add.isPending} onClick={() => add.mutate()}>
                    {add.isPending ? (video.file ? "Video yükleniyor…" : "Kaydediliyor…") : "Çözümü paylaş"}
                  </Button>
                  <Button variant="ghost" onClick={() => setAdding(false)}>
                    Vazgeç
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="secondary" onClick={() => setAdding(true)}>
                Çözüm ekle
              </Button>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}

function Assistant({ questionId }: { questionId: string }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <section className="mt-6 rounded-2xl border border-border bg-card">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">Yapay Zeka Asistanı</h2>
          <p className="text-sm text-muted-foreground">Soruyu adım adım anlatır, takıldığın yeri sorabilirsin.</p>
        </div>
        <Button variant={open ? "outline" : "default"} size="sm" aria-expanded={open} onClick={() => setOpen((prev) => !prev)}>
          {open ? "Asistanı gizle" : "Asistana sor"}
        </Button>
      </div>
      {open ? (
        <div className="border-t border-border px-4 py-4">
          {user ? (
            <Suspense fallback={<LoadingState />}>
              <QuestionAssistant questionId={questionId} userId={user.id} />
            </Suspense>
          ) : (
            <Button type="button" variant="outline" onClick={() => askToJoin("Soru asistanını kullanmak")}>Asistana sor</Button>
          )}
        </div>
      ) : null}
    </section>
  );
}

function CommentRow({ c, onReply, onDelete, canDelete, accepted, onAccept }: { c: CommentItem; onReply?: () => void; onDelete: () => unknown | Promise<unknown>; canDelete: boolean; accepted?: boolean; onAccept?: ((accept: boolean) => void) | undefined }) {
  const { user } = useAuth();
  const confirmation = useConfirmation();
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2.5">
      {confirmation.dialog}
      <UserAvatar src={c.author?.avatarSrc} name={c.author?.username ?? "?"} className="size-8 text-xs" />
      <div className="min-w-0">
        <p className="text-sm">
          {c.author ? (
            <Link to="/u/$username" params={{ username: c.author.username }} className="font-semibold hover:underline">
              @{c.author.username}
            </Link>
          ) : (
            <span className="font-semibold">kullanıcı</span>
          )}{" "}
          <span className="text-xs text-muted-foreground">{timeAgo(c.created_at)}</span>
          {accepted ? <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 align-middle text-xs font-semibold text-success"><CheckCircle2 className="size-3.5" aria-hidden="true" /> Çözdü</span> : null}
        </p>
        <p className="whitespace-pre-wrap break-words text-sm">{c.content}</p>
        <div className="mt-1 flex gap-3 text-xs text-muted-foreground">
          {onReply && user ? (
            <button type="button" className="font-medium hover:text-foreground" onClick={onReply}>
              Yanıtla
            </button>
          ) : null}
          {onAccept ? (
            <button type="button" className="font-semibold text-success hover:underline" onClick={() => confirmation.ask(accepted ? { title: "Seçim geri alınsın mı?", description: "Bu yorum artık en iyi çözüm olarak görünmeyecek ve verilen puan geri alınacak.", confirmLabel: "Evet, geri al", onConfirm: () => onAccept(false) } : { title: "Bu yorum sorunu çözdü mü?", description: "Yorum en üstte “Çözdü” olarak görünecek ve yazan kişi 15 puan kazanacak.", confirmLabel: "Evet, çözdü", onConfirm: () => onAccept(true) })}>
              {accepted ? "Seçimi geri al" : "Çözdü olarak işaretle"}
            </button>
          ) : null}
          {canDelete ? (
            <button type="button" className="font-medium hover:text-foreground" onClick={() => confirmation.ask({ title: "Yorum silinsin mi?", description: "Bu yorum kalıcı olarak silinecek.", confirmLabel: "Evet, sil", danger: true, onConfirm: onDelete })}>
              Sil
            </button>
          ) : null}
          {user && user.id !== c.user_id ? (
            <ReportDialog
              commentId={c.id}
              trigger={
                <button type="button" className="font-medium hover:text-foreground">
                  Bildir
                </button>
              }
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Comments({ q }: { q: QuestionItem }) {
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const comments = useQuery({ queryKey: ["question", q.id, "comments"], queryFn: () => fetchComments(q.id) });
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ["question", q.id] }), qc.invalidateQueries({ queryKey: ["questions"] })]);

  const add = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Yorum yapmak için giriş yapmalısın.");
      const { error } = await supabase.from("comments").insert({ question_id: q.id, user_id: user.id, content: text.trim(), ...(replyTo ? { parent_id: replyTo.id } : {}) });
      if (error) throw new Error(error.message.includes("row-level") ? "Yorum gönderilemedi. Hesabın kısıtlanmış olabilir." : error.message);
    },
    onSuccess: async () => {
      setText("");
      setReplyTo(null);
      await refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("comments").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: (e) => toast.error(e.message),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) add.mutate();
  };
  const accept = useMutation({
    mutationFn: async ({ id, on }: { id: string; on: boolean }) => {
      const { error } = await supabase.from("questions").update({ accepted_comment_id: on ? id : null }).eq("id", q.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async (_d, v) => { toast.success(v.on ? "Yorum en iyi çözüm olarak işaretlendi." : "Seçim geri alındı."); await refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const all = comments.data ?? [];
  // The chosen answer and its thread come first.
  const chosenRoot = all.find((c) => c.id === q.accepted_comment_id);
  const topId = chosenRoot ? (chosenRoot.parent_id ?? chosenRoot.id) : null;
  const roots = all.filter((c) => !c.parent_id).sort((a, b) => Number(b.id === topId) - Number(a.id === topId));
  const canPick = (c: CommentItem) => (q.user_id === user?.id && c.user_id !== user.id ? (on: boolean) => accept.mutate({ id: c.id, on }) : undefined);

  return (
    <section id="yorumlar" className="mt-6 scroll-mt-20 rounded-2xl border border-border bg-card p-4">
      <h2 className="text-lg font-bold">Yorumlar ({q.comment_count})</h2>
      <div className="mt-4">
        {comments.isPending ? (
          <LoadingState />
        ) : comments.isError ? (
          <ErrorState message={comments.error.message} onRetry={() => void comments.refetch()} />
        ) : roots.length === 0 ? (
          <EmptyState icon={MessageCircle} title="Henüz yorum yok" text="İlk yorumu sen yaz." />
        ) : (
          <ul className="space-y-4">
            {roots.map((c) => (
              <li key={c.id}>
                <CommentRow c={c} onReply={() => setReplyTo(c)} onDelete={() => remove.mutateAsync(c.id)} canDelete={c.user_id === user?.id || isAdmin} accepted={c.id === q.accepted_comment_id} onAccept={canPick(c)} />
                <ul className="ml-10 mt-3 space-y-3 border-l border-border pl-3 empty:hidden">
                  {all
                    .filter((r) => r.parent_id === c.id)
                    .map((r) => (
                      <li key={r.id}>
                        <CommentRow c={r} onDelete={() => remove.mutateAsync(r.id)} canDelete={r.user_id === user?.id || isAdmin} accepted={r.id === q.accepted_comment_id} onAccept={canPick(r)} />
                      </li>
                    ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
      {user ? (
        <form onSubmit={onSubmit} className="mt-5">
          {replyTo ? (
            <p className="mb-2 text-xs text-muted-foreground">
              @{replyTo.author?.username ?? "kullanıcı"} kişisine yanıt yazıyorsun ·{" "}
              <button type="button" className="font-medium text-primary" onClick={() => setReplyTo(null)}>
                Vazgeç
              </button>
            </p>
          ) : null}
          <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Yorumunu yaz…" aria-label="Yorum" maxLength={1000} rows={3} />
          <Button type="submit" className="mt-2" disabled={!text.trim() || add.isPending}>
            {replyTo ? "Yanıtla" : "Yorum yap"}
          </Button>
        </form>
      ) : (
        <div className="mt-5"><Button type="button" variant="outline" onClick={() => askToJoin("Yorum yapmak")}>Yorum yaz</Button></div>
      )}
    </section>
  );
}

function QuestionPage() {
  const { id } = Route.useParams();
  const { user, loading, isAdmin } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const reactions = useReactions();
  const like = useToggleReaction("likes");
  const save = useToggleReaction("bookmarks");
  const follow = useToggleFollow();
  const [active, setActive] = useState(0);
  const confirmation = useConfirmation();
  const official = useMutation({
    mutationFn: async ({ questionId, value }: { questionId: string; value: boolean }) => {
      const { error } = await supabase.rpc("admin_set_official", { _question_id: questionId, _official: value });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      toast.success("Resmi soru onayı güncellendi.");
      await Promise.all(["questions", "question", "archive", "admin"].map((key) => qc.invalidateQueries({ queryKey: [key] })));
    },
    onError: (e) => toast.error(e.message),
  });

  const query = useQuery({ queryKey: ["question", id, "detail", user?.id ?? null], queryFn: () => fetchQuestion(id), enabled: !loading });
  const remove = useMutation({
    mutationFn: async (q: QuestionItem) => {
      const { error } = await supabase.from("questions").delete().eq("id", q.id);
      if (error) throw new Error(error.message);
      if (q.user_id === user?.id) await removeImages(q.images.map((i) => i.path));
    },
    onSuccess: async () => {
      toast.success("Soru silindi.");
      await qc.invalidateQueries({ queryKey: ["questions"] });
      await navigate({ to: "/" });
    },
    onError: (e) => toast.error(e.message),
  });

  if (loading || query.isPending) return <LoadingState />;
  if (query.isError) return <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />;
  const q = query.data;
  if (!q) {
    return (
      <EmptyState
        icon={Search}
        title="Soru bulunamadı"
        text="Bu soru silinmiş, taslak durumunda ya da bağlantı hatalı olabilir."
        action={
          <Button asChild>
            <Link to="/">Ana sayfaya dön</Link>
          </Button>
        }
      />
    );
  }

  const liked = reactions.data?.likes.has(q.id) ?? false;
  const saved = reactions.data?.bookmarks.has(q.id) ?? false;
  const mine = q.user_id === user?.id;
  const following = reactions.data?.following.has(q.user_id) ?? false;
  const current = q.images[active] ?? q.images[0];
  const needLogin = (what: string) => {
    if (user) return false;
    askToJoin(what);
    return true;
  };
  const share = async () => {
    const url = `${window.location.origin}/soru/${q.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: q.title, url });
        return;
      } catch {
        return;
      }
    }
    await copyQuestionLink(q.id);
  };

  return (
    <article className="mx-auto max-w-3xl">
      {confirmation.dialog}
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        {q.author ? (
          <Link to="/u/$username" params={{ username: q.author.username }} className="flex min-w-0 items-center gap-3">
            <UserAvatar src={q.author.avatarSrc} name={q.author.display_name || q.author.username} className="size-11 text-base" />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{q.author.display_name || q.author.username}</span>
              <span className="block truncate text-sm text-muted-foreground">
                @{q.author.username} · {new Date(q.created_at).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })}
              </span>
            </span>
          </Link>
        ) : (
          <span />
        )}
        {user && !mine ? (
          <Button size="sm" variant={following ? "outline" : "default"} disabled={follow.isPending} onClick={() => follow.mutate({ targetId: q.user_id, active: following })}>
            {following ? "Takiptesin" : "Takip et"}
          </Button>
        ) : null}
      </header>

      <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs">
        {q.is_official ? <OfficialBadge /> : null}
        <span className="rounded-full bg-primary px-2.5 py-1 font-semibold text-primary-foreground">{q.exam_type}</span>
        <span className="rounded-full bg-secondary px-2.5 py-1 font-medium text-secondary-foreground">{subjectLabel(q.subject)}</span>
        <DifficultyStars value={q.difficulty} />
        {q.topic ? <span className="rounded-full bg-muted px-2.5 py-1 text-muted-foreground">{q.topic.name}{q.subtopic ? ` › ${q.subtopic.name}` : ""}</span> : null}
        {q.status === "draft" ? <span className="rounded-full bg-muted px-2.5 py-1 font-semibold">Taslak · yalnızca sen görürsün</span> : null}
      </div>
      <h1 className="mt-3 text-2xl font-extrabold leading-tight tracking-tight">{q.title}</h1>
      {q.description ? <MathText text={q.description} className="mt-2 text-sm leading-relaxed text-muted-foreground" /> : null}

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-muted">
        {current?.url ? (
          <img src={current.url} alt={`${q.title} – soru görseli ${active + 1}`} fetchPriority="high" className="max-h-[70vh] w-full object-contain" />
        ) : (
          <div className="flex aspect-video items-center justify-center text-sm text-muted-foreground">Görsel yüklenemedi</div>
        )}
      </div>
      {q.images.length > 1 ? (
        <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {q.images.map((im, i) => (
            <li key={im.id}>
              <button type="button" onClick={() => setActive(i)} aria-label={`${i + 1}. görseli göster`} aria-pressed={i === active} className={`block overflow-hidden rounded-lg border-2 ${i === active ? "border-primary" : "border-transparent"}`}>
                {im.url ? <img src={im.url} alt="" loading="lazy" className="size-16 object-cover" /> : <span className="block size-16 bg-muted" />}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <QuestionVideo q={q} />
      <QuestionSolutionVideo q={q} />
      {isAdmin ? <QuestionVideoManager q={q} /> : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant={liked ? "default" : "outline"} size="sm" aria-pressed={liked} disabled={like.isPending} onClick={() => !needLogin("Beğenmek") && like.mutate({ questionId: q.id, active: liked })}>
          <Heart className={`size-4 ${liked ? "fill-current" : ""}`} /> {q.like_count} beğeni
        </Button>
        <Button variant={saved ? "default" : "outline"} size="sm" aria-pressed={saved} disabled={save.isPending} onClick={() => !needLogin("Kaydetmek") && save.mutate({ questionId: q.id, active: saved })}>
          <Bookmark className={`size-4 ${saved ? "fill-current" : ""}`} /> {saved ? "Kaydedildi" : "Kaydet"}
        </Button>
        <Button variant="outline" size="sm" onClick={() => void share()}>
          <Share2 className="size-4" /> Paylaş
        </Button>
        <Button variant="outline" size="sm" onClick={() => void copyQuestionLink(q.id)}>
          <Link2 className="size-4" /> Bağlantıyı kopyala
        </Button>
        <Button asChild variant="outline" size="sm">
          <a href={googleSearchUrl(q.title, q.description)} target="_blank" rel="noopener noreferrer">
            <Search className="size-4" /> Google'da ara
          </a>
        </Button>
        {user ? <CollectionDialog questionId={q.id} /> : null}
        {q.status === "published" ? <QuestionShareTools q={q} slug={slugify(q.title)} /> : null}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {current ? <ExportButton label="Görseli indir" icon={<ImageDown className="size-4" />} build={() => buildImageFile(current.path, `${slugify(q.title)}-${active + 1}`)} /> : null}
        <ExportButton label="Tüm görseller (ZIP)" icon={<ImageDown className="size-4" />} build={async () => buildImagesZip(q, await fetchSolutions(q.id))} />
        <ExportButton label="PDF olarak indir" icon={<FileDown className="size-4" />} build={() => buildQuestionsPdf([q], q.title)} />
        {mine ? (
          <Button asChild variant="outline" size="sm">
            <Link to="/paylas" search={{ duzenle: q.id }}>
              <Pencil className="size-4" /> Düzenle
            </Link>
          </Button>
        ) : null}
        {isAdmin ? <Button variant="outline" size="sm" disabled={official.isPending} onClick={() => confirmation.ask({
          title: q.is_official ? "Resmi soru onayı kaldırılsın mı?" : "Soru resmi olarak onaylansın mı?",
          description: `“${q.title}” ${q.is_official ? "resmi soru rozetini kaybedecek ve resmi filtresinden çıkacak." : "Resmi Soru rozetiyle gösterilecek ve resmi filtresinde listelenecek."}`,
          confirmLabel: "Evet, onayla", onConfirm: () => official.mutateAsync({ questionId: q.id, value: !q.is_official }),
        })}>{q.is_official ? "Resmi onayı kaldır" : "Resmi olarak onayla"}</Button> : null}
        {mine || isAdmin ? <Button variant="outline" size="sm" disabled={remove.isPending} onClick={() => confirmation.ask({
          title: "Soru silinsin mi?", description: `“${q.title}” sorusu, çözümleri ve yorumlarıyla kalıcı olarak silinecek. Bu işlem geri alınamaz.`,
          confirmLabel: "Evet, sil", danger: true, onConfirm: () => remove.mutateAsync(q),
        })}><Trash2 className="size-4" /> Sil</Button> : null}
        {user && !mine ? (
          <ReportDialog
            questionId={q.id}
            trigger={
              <Button variant="ghost" size="sm">
                <Flag className="size-4" /> Bildir
              </Button>
            }
          />
        ) : null}
      </div>

      <Solutions key={q.id} q={q} />
      <Assistant key={`asistan-${q.id}`} questionId={q.id} />
      <Comments q={q} />
    </article>
  );
}
