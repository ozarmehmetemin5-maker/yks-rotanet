import { useEffect, useRef, useState } from "react";
import { ExternalLink, Play, Trash2, Video } from "lucide-react";
import { toast } from "sonner";
import { fetchVideoBlob } from "@/lib/storage";
import { formatMegabytes, parseYoutubeId, validateVideo, VIDEO_ACCEPT, youtubeEmbedUrl, youtubeWatchUrl } from "@/lib/video-rules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type VideoDraft = { youtube: string; file: File | null };

export function emptyVideo(): VideoDraft {
  return { youtube: "", file: null };
}

export function hasVideo(video: VideoDraft): boolean {
  return Boolean(video.file) || video.youtube.trim().length > 0;
}

function PlayBadge() {
  return (
    <span className="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
      <Play className="size-6 translate-x-0.5" fill="currentColor" />
    </span>
  );
}

export function YoutubePlayer({ id, title }: { id: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <div>
      <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-border bg-muted">
        {playing ? (
          <iframe
            src={youtubeEmbedUrl(id)}
            title={title}
            className="absolute inset-0 size-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        ) : (
          <button type="button" className="group absolute inset-0 flex size-full items-center justify-center" aria-label={`${title} videosunu oynat`} onClick={() => setPlaying(true)}>
            <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
            <span className="relative transition-transform group-hover:scale-105"><PlayBadge /></span>
          </button>
        )}
      </div>
      <a href={youtubeWatchUrl(id)} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-2 hover:underline">
        <ExternalLink className="size-3.5" /> YouTube'da aç
      </a>
    </div>
  );
}

function UploadedPlayer({ path, title }: { path: string; title: string }) {
  const [state, setState] = useState<{ status: "idle" | "loading" | "error" } | { status: "ready"; url: string }>({ status: "idle" });
  const urlRef = useRef<string | null>(null);
  useEffect(() => () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);

  const load = async () => {
    setState({ status: "loading" });
    try {
      const blob = await fetchVideoBlob(path);
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      setState({ status: "ready", url });
    } catch {
      setState({ status: "error" });
    }
  };

  if (state.status === "ready") {
    return <video src={state.url} controls autoPlay playsInline aria-label={title} className="aspect-video w-full rounded-lg border border-border bg-muted" />;
  }
  return (
    <div>
      <button
        type="button"
        disabled={state.status === "loading"}
        aria-label={`${title} videosunu oynat`}
        onClick={() => void load()}
        className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-lg border border-border bg-muted text-sm font-medium text-muted-foreground"
      >
        <PlayBadge />
        {state.status === "loading" ? "Video hazırlanıyor…" : "Çözüm videosunu oynat"}
      </button>
      {state.status === "error" ? <p role="alert" className="mt-1.5 text-sm text-destructive">Video açılamadı. Tekrar denemek için dokun.</p> : null}
    </div>
  );
}

/** Videos of one solution. Nothing is fetched until the student presses play. */
export function SolutionVideos({ videoPath, youtubeId, title }: { videoPath: string | null; youtubeId: string | null; title: string }) {
  if (!videoPath && !youtubeId) return null;
  return (
    <div className="space-y-3">
      {videoPath ? <UploadedPlayer path={videoPath} title={title} /> : null}
      {youtubeId ? <YoutubePlayer id={youtubeId} title={title} /> : null}
    </div>
  );
}

export function VideoField({ video, onChange }: { video: VideoDraft; onChange: (next: VideoDraft) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const link = video.youtube.trim();
  const linkBad = link.length > 0 && !parseYoutubeId(link);
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="flex items-center gap-2 text-sm font-semibold"><Video className="size-4" /> Çözüm videosu (isteğe bağlı)</p>
      <p className="mt-1 text-xs text-muted-foreground">YouTube linki ekleyebilir, videoyu doğrudan siteye yükleyebilir ya da ikisini birden yapabilirsin.</p>
      <label className="mt-3 block text-sm font-medium" htmlFor="cozum-youtube">YouTube linki</label>
      <Input
        id="cozum-youtube"
        type="url"
        inputMode="url"
        className="mt-1"
        placeholder="https://www.youtube.com/watch?v=…"
        value={video.youtube}
        maxLength={200}
        aria-invalid={linkBad}
        onChange={(e) => onChange({ ...video, youtube: e.target.value })}
      />
      {linkBad ? <p role="alert" className="mt-1 text-xs text-destructive">Bu bir YouTube video linki gibi görünmüyor.</p> : null}
      <input
        ref={fileRef}
        type="file"
        accept={VIDEO_ACCEPT}
        hidden
        aria-label="Çözüm videosu dosyası seç"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const problem = validateVideo(file);
          if (problem) toast.error(problem);
          else onChange({ ...video, file });
        }}
      />
      {video.file ? (
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
          <span className="min-w-0 truncate">{video.file.name} · {formatMegabytes(video.file.size)}</span>
          <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Videoyu kaldır" onClick={() => onChange({ ...video, file: null })}>
            <Trash2 className="size-4" />
          </Button>
        </div>
      ) : (
        <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => fileRef.current?.click()}>
          <Video className="size-4" /> Video dosyası yükle
        </Button>
      )}
      <p className="mt-2 text-xs text-muted-foreground">MP4, WEBM veya MOV · en fazla 100 MB. Daha uzun çekimler için YouTube linki kullan.</p>
    </div>
  );
}
