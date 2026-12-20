import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Play, Trash2, Video } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { QuestionItem } from "@/lib/data";
import { validateImage } from "@/lib/image-rules";
import { fetchImageBlob, fetchVideoBlob, removeImages, removeVideos, uploadImage, uploadQuestionVideo } from "@/lib/storage";
import { formatClock, formatMegabytes, normalizeVideoLink, parseVideoSource, QUESTION_VIDEO_ACCEPT, readResume, resumeAt, validateQuestionVideo, vimeoEmbedUrl } from "@/lib/video-rules";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useConfirmation } from "./confirmation";
import { YoutubePlayer } from "./solution-video";

// The player itself stays out of the page's first load; it arrives when a student presses play.
const VideoPlayer = lazy(() => import("./video-player"));

type VideoTarget = Pick<QuestionItem, "id" | "video_url" | "video_poster">;

export type QuestionVideoDraft = { link: string; file: File | null; poster: File | null; remove: boolean };

export function emptyQuestionVideo(): QuestionVideoDraft {
  return { link: "", file: null, poster: null, remove: false };
}

export function questionVideoChanged(d: QuestionVideoDraft): boolean {
  return d.remove || Boolean(d.file) || Boolean(d.poster) || d.link.trim().length > 0;
}

/** A Turkish message for what is wrong with the draft, or null. */
export function questionVideoProblem(d: QuestionVideoDraft, hasCurrent: boolean): string | null {
  if (d.remove) return null;
  if (d.file) { const problem = validateQuestionVideo(d.file); if (problem) return problem; }
  else if (d.link.trim() && !normalizeVideoLink(d.link)) return "Bu bir YouTube ya da Vimeo video linki gibi görünmüyor.";
  if (d.poster) {
    const problem = validateImage(d.poster);
    if (problem) return problem;
    if (!d.file && !d.link.trim() && !hasCurrent) return "Kapak görseli için önce bir video ekle.";
  }
  return null;
}

/** A still from the first second of the video, used as its cover when none was chosen. */
async function capturePoster(file: File): Promise<File | null> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<File | null>((resolve) => {
      const video = document.createElement("video");
      const timer = window.setTimeout(() => resolve(null), 8000);
      const finish = (value: File | null) => { window.clearTimeout(timer); resolve(value); };
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";
      video.onerror = () => finish(null);
      video.onloadeddata = () => { video.currentTime = Math.min(1, (video.duration || 2) / 2); };
      video.onseeked = () => {
        if (!video.videoWidth) return finish(null);
        const scale = Math.min(1, 1280 / video.videoWidth);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return finish(null);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => finish(blob ? new File([blob], "kapak.jpg", { type: "image/jpeg" }) : null), "image/jpeg", 0.8);
      };
      video.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Uploads what the draft holds and records it through the administrator-only database function; cleans up after itself. */
export async function saveQuestionVideo(userId: string, current: VideoTarget, draft: QuestionVideoDraft, onProgress: (percent: number | null) => void): Promise<void> {
  const problem = questionVideoProblem(draft, Boolean(current.video_url));
  if (problem) throw new Error(problem);
  if (!questionVideoChanged(draft)) return;
  let url = current.video_url, poster = current.video_poster;
  let freshVideo: string | null = null, freshPoster: string | null = null;
  try {
    if (draft.remove) { url = null; poster = null; }
    else {
      if (draft.file) {
        url = freshVideo = await uploadQuestionVideo(userId, draft.file, onProgress);
        poster = null;
        if (!draft.poster) {
          const shot = await capturePoster(draft.file);
          if (shot) poster = freshPoster = await uploadImage(userId, "poster", shot).catch(() => null);
        }
      } else if (draft.link.trim()) { url = normalizeVideoLink(draft.link); poster = null; }
      if (draft.poster) poster = freshPoster = await uploadImage(userId, "poster", draft.poster);
    }
    // The generated types mark these arguments as text; the function itself accepts null to clear them.
    const { error } = await supabase.rpc("admin_set_question_video", { _question_id: current.id, _video_url: url as string, _video_poster: poster as string });
    if (error) throw new Error(error.message);
  } catch (e) {
    if (freshVideo) await removeVideos([freshVideo]);
    if (freshPoster) await removeImages([freshPoster]);
    throw e;
  } finally {
    onProgress(null);
  }
  if (current.video_url && current.video_url !== url && !/^https?:\/\//.test(current.video_url)) await removeVideos([current.video_url]);
  if (current.video_poster && current.video_poster !== poster) await removeImages([current.video_poster]);
}

function UploadProgress({ percent }: { percent: number }) {
  return (
    <div className="mt-3">
      <div className="mb-1 flex justify-between text-xs font-medium"><span>Video yükleniyor…</span><span className="tabular-nums">%{percent}</span></div>
      <div role="progressbar" aria-label="Video yükleme ilerlemesi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-2.5 overflow-hidden rounded-full bg-secondary">
        <span className="block h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Yükleme bitene kadar bu sayfayı kapatma.</p>
    </div>
  );
}

function describe(value: string | null): string {
  const source = parseVideoSource(value);
  return !source ? "Bu soruda henüz çözüm videosu yok." : source.kind === "file" ? "Bu soruda yüklenmiş bir çözüm videosu var." : source.kind === "youtube" ? "Bu soruda bir YouTube çözüm videosu var." : "Bu soruda bir Vimeo çözüm videosu var.";
}

/** The administrator's form fields: a file or a YouTube/Vimeo link, plus an optional cover image. */
export function QuestionVideoField({ draft, onChange, current, progress, disabled = false, allowRemove = false }: { draft: QuestionVideoDraft; onChange: (next: QuestionVideoDraft) => void; current: string | null; progress: number | null; disabled?: boolean; allowRemove?: boolean }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const posterRef = useRef<HTMLInputElement>(null);
  const link = draft.link.trim();
  const linkBad = !draft.file && link.length > 0 && !normalizeVideoLink(link);
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="text-sm text-muted-foreground">{describe(current)}{current ? " Yeni bir dosya ya da link seçersen onun yerine geçer." : ""}</p>
      {draft.remove ? (
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-destructive/40 px-3 py-2 text-sm">
          <span className="min-w-0">Kaydedince mevcut video kaldırılacak.</span>
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onChange({ ...draft, remove: false })}>Vazgeç</Button>
        </div>
      ) : (
        <>
          <input ref={fileRef} type="file" accept={QUESTION_VIDEO_ACCEPT} hidden aria-label="Çözüm videosu dosyası seç" onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            const problem = validateQuestionVideo(file);
            if (problem) toast.error(problem);
            else onChange({ ...draft, file, link: "" });
          }} />
          {draft.file ? (
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
              <span className="min-w-0 truncate">{draft.file.name} · {formatMegabytes(draft.file.size)}</span>
              <Button type="button" variant="ghost" size="icon" aria-label="Seçilen videoyu kaldır" disabled={disabled} onClick={() => onChange({ ...draft, file: null })}><Trash2 className="size-4" /></Button>
            </div>
          ) : (
            <>
              <Button type="button" variant="outline" className="mt-3" disabled={disabled} onClick={() => fileRef.current?.click()}><Video className="size-4" /> Video dosyası seç</Button>
              <p className="mt-1.5 text-xs text-muted-foreground">MP4 veya WEBM · en fazla 200 MB.</p>
              <label className="mt-3 block text-sm font-medium" htmlFor="soru-video-link">ya da YouTube / Vimeo linki</label>
              <Input id="soru-video-link" type="url" inputMode="url" className="mt-1" placeholder="https://www.youtube.com/watch?v=… ya da https://vimeo.com/…" value={draft.link} maxLength={200} disabled={disabled} aria-invalid={linkBad} onChange={(e) => onChange({ ...draft, link: e.target.value })} />
              {linkBad ? <p role="alert" className="mt-1 text-xs text-destructive">Bu bir YouTube ya da Vimeo video linki gibi görünmüyor.</p> : null}
            </>
          )}
          <input ref={posterRef} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Kapak görseli seç" onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            const problem = validateImage(file);
            if (problem) toast.error(problem);
            else onChange({ ...draft, poster: file });
          }} />
          {draft.poster ? (
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
              <span className="min-w-0 truncate">Kapak: {draft.poster.name}</span>
              <Button type="button" variant="ghost" size="icon" aria-label="Seçilen kapağı kaldır" disabled={disabled} onClick={() => onChange({ ...draft, poster: null })}><Trash2 className="size-4" /></Button>
            </div>
          ) : (
            <div className="mt-3">
              <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => posterRef.current?.click()}><ImagePlus className="size-4" /> Kapak görseli seç (isteğe bağlı)</Button>
              <p className="mt-1 text-xs text-muted-foreground">Seçmezsen yüklenen videonun ilk saniyesinden bir kare kapak olur.</p>
            </div>
          )}
          {allowRemove && current ? <Button type="button" variant="ghost" size="sm" className="mt-2 text-destructive" disabled={disabled} onClick={() => onChange({ ...emptyQuestionVideo(), remove: true })}><Trash2 className="size-4" /> Mevcut videoyu kaldır</Button> : null}
        </>
      )}
      {progress !== null ? <UploadProgress percent={progress} /> : null}
    </div>
  );
}

/** A cover image read under the viewer's own access; null until it arrives or when there is none. */
function usePoster(path: string | null): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!path) { setUrl(undefined); return; }
    let alive = true, made: string | null = null;
    fetchImageBlob(path).then((blob) => {
      if (!alive) return;
      made = URL.createObjectURL(blob);
      setUrl(made);
    }).catch(() => undefined);
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [path]);
  return url;
}

function Cover({ poster, title, hint, onPlay }: { poster: string | undefined; title: string; hint?: string | undefined; onPlay: () => void }) {
  return (
    <button type="button" aria-label={`${title} videosunu oynat`} onClick={onPlay} className="group relative flex aspect-video w-full flex-col items-center justify-center gap-3 overflow-hidden rounded-lg border border-border bg-muted text-sm font-medium">
      {poster ? <img src={poster} alt="" className="absolute inset-0 size-full object-cover" /> : null}
      <span className="relative flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform group-hover:scale-105"><Play className="size-6 translate-x-0.5" fill="currentColor" /></span>
      <span className="relative rounded-full bg-background/90 px-3 py-1 text-foreground">{hint ?? "Çözüm videosunu oynat"}</span>
    </button>
  );
}

function FileVideo({ q, path, title }: { q: QuestionItem; path: string; title: string }) {
  const [started, setStarted] = useState(false);
  const [saved, setSaved] = useState(0);
  const poster = usePoster(q.video_poster);
  const key = `soru:${q.id}`;
  useEffect(() => setSaved(resumeAt(readResume(key), Number.NaN)), [key]);
  const published = q.status === "published";
  // Published videos stream from the site (so phones can seek at once); drafts are read under the viewer's own access.
  const load = useCallback(async (attempt: number) => published
    ? `/api/public/soru-video/${q.id}?v=${encodeURIComponent(path.slice(-16))}${attempt ? `&r=${attempt}` : ""}`
    : URL.createObjectURL(await fetchVideoBlob(path)), [published, q.id, path]);
  if (!started) return <Cover poster={poster} title={title} hint={saved ? `Kaldığın yerden devam et (${formatClock(saved)})` : undefined} onPlay={() => setStarted(true)} />;
  return (
    <Suspense fallback={<div role="status" className="skeleton aspect-video w-full rounded-lg"><span className="sr-only">Video hazırlanıyor…</span></div>}>
      <VideoPlayer load={load} poster={poster} title={title} resumeKey={key} />
    </Suspense>
  );
}

function VimeoVideo({ id, hash, poster, title }: { id: string; hash: string | null; poster: string | undefined; title: string }) {
  const [playing, setPlaying] = useState(false);
  if (!playing) return <Cover poster={poster} title={title} onPlay={() => setPlaying(true)} />;
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-border bg-black">
      <iframe src={vimeoEmbedUrl(id, hash)} title={title} className="absolute inset-0 size-full" allow="autoplay; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
    </div>
  );
}

function VimeoWithPoster({ q, id, hash, title }: { q: QuestionItem; id: string; hash: string | null; title: string }) {
  return <VimeoVideo id={id} hash={hash} poster={usePoster(q.video_poster)} title={title} />;
}

/** The administrator's solution video on the question page. Nothing is fetched until play is pressed; no sign-in needed. */
export function QuestionSolutionVideo({ q }: { q: QuestionItem }) {
  const source = parseVideoSource(q.video_url);
  if (!source) return null;
  const title = `${q.title} – çözüm videosu`;
  return (
    <section aria-labelledby="solution-video" className="mt-5">
      <h2 id="solution-video" className="text-lg font-bold">Çözüm videosu</h2>
      <div className="mt-3">
        {source.kind === "file" ? <FileVideo q={q} path={source.path} title={title} />
          : source.kind === "youtube" ? <YoutubePlayer id={source.id} title={title} />
          : <VimeoWithPoster q={q} id={source.id} hash={source.hash} title={title} />}
      </div>
    </section>
  );
}

/** Administrator-only: add, replace or delete the question's solution video from the question page. */
export function QuestionVideoManager({ q }: { q: QuestionItem }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const confirmation = useConfirmation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<QuestionVideoDraft>(emptyQuestionVideo);
  const [progress, setProgress] = useState<number | null>(null);
  const save = useMutation({
    mutationFn: async (next: QuestionVideoDraft) => {
      if (!user) throw new Error("Giriş yapmalısın.");
      await saveQuestionVideo(user.id, q, next, setProgress);
    },
    onSuccess: async (_, next) => {
      toast.success(next.remove ? "Çözüm videosu silindi." : "Çözüm videosu kaydedildi.");
      setOpen(false);
      setDraft(emptyQuestionVideo());
      await Promise.all([qc.invalidateQueries({ queryKey: ["question"] }), qc.invalidateQueries({ queryKey: ["questions"] })]);
    },
  });
  const problem = questionVideoProblem(draft, Boolean(q.video_url));
  return (
    <section aria-labelledby="video-manage" className="mt-4 rounded-2xl border border-dashed border-border p-4">
      <h2 id="video-manage" className="text-sm font-semibold">Çözüm videosu (yalnızca yönetici görür)</h2>
      {open ? (
        <form className="mt-3" onSubmit={(e) => { e.preventDefault(); if (problem) return void toast.error(problem); save.mutate(draft, { onError: (err) => toast.error(err.message) }); }}>
          <QuestionVideoField draft={draft} onChange={setDraft} current={q.video_url} progress={progress} disabled={save.isPending} />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="submit" disabled={save.isPending || !questionVideoChanged(draft)}>{save.isPending ? "Kaydediliyor…" : "Videoyu kaydet"}</Button>
            <Button type="button" variant="ghost" disabled={save.isPending} onClick={() => { setOpen(false); setDraft(emptyQuestionVideo()); }}>Vazgeç</Button>
          </div>
        </form>
      ) : (
        <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
          <p className="min-w-0 text-sm text-muted-foreground">{describe(q.video_url)}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}><Video className="size-4" /> {q.video_url ? "Videoyu değiştir" : "Çözüm videosu ekle"}</Button>
          {q.video_url ? (
            <Button type="button" variant="outline" size="sm" disabled={save.isPending} onClick={() => confirmation.ask({
              title: "Çözüm videosu silinsin mi?",
              description: `“${q.title}” sorusunun çözüm videosu ve kapağı kalıcı olarak silinecek. Öğrenciler artık izleyemeyecek.`,
              confirmLabel: "Evet, sil", danger: true,
              onConfirm: () => save.mutateAsync({ ...emptyQuestionVideo(), remove: true }),
            })}><Trash2 className="size-4" /> Videoyu sil</Button>
          ) : null}
        </div>
      )}
      {confirmation.dialog}
    </section>
  );
}
