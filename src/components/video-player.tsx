import { useEffect, useRef, useState } from "react";
import { RotateCcw, RotateCw } from "lucide-react";
import { PLAYBACK_SPEEDS, readResume, resumeAt, writeResume } from "@/lib/video-rules";
import { Button } from "@/components/ui/button";

type State = { status: "loading" } | { status: "ready"; src: string } | { status: "error" };

/**
 * The watching screen for an uploaded video: native controls (so full screen and landscape work on every phone),
 * plus 10-second jumps, playback speed and "continue where you stopped". Loaded only after the student presses play.
 * `load` must be stable between renders; it runs again for every retry.
 */
export default function VideoPlayer({ load, poster, title, resumeKey }: { load: (attempt: number) => Promise<string>; poster?: string | undefined; title: string; resumeKey: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const saved = useRef(0);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>({ status: "loading" });
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    setState({ status: "loading" });
    load(attempt).then((src) => {
      if (!alive) { if (src.startsWith("blob:")) URL.revokeObjectURL(src); return; }
      made = src;
      setState({ status: "ready", src });
    }).catch(() => { if (alive) setState({ status: "error" }); });
    return () => {
      alive = false;
      if (made?.startsWith("blob:")) URL.revokeObjectURL(made);
    };
  }, [load, attempt]);

  const remember = (v: HTMLVideoElement) => {
    saved.current = v.currentTime;
    writeResume(resumeKey, v.currentTime);
  };
  const jump = (by: number) => {
    const v = ref.current;
    if (!v) return;
    const end = Number.isFinite(v.duration) ? v.duration : v.currentTime + by;
    v.currentTime = Math.max(0, Math.min(end, v.currentTime + by));
  };
  const pick = (value: number) => {
    setSpeed(value);
    if (ref.current) ref.current.playbackRate = value;
  };

  if (state.status === "error") {
    return (
      <div role="alert" className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-lg border border-border bg-muted p-4 text-center">
        <p className="text-sm font-medium">Video yüklenemedi. Bağlantını kontrol edip tekrar dene.</p>
        <Button type="button" onClick={() => setAttempt((n) => n + 1)}><RotateCw className="size-4" /> Tekrar dene</Button>
      </div>
    );
  }
  return (
    <div>
      {state.status === "loading" ? (
        <div role="status" className="skeleton flex aspect-video w-full items-center justify-center rounded-lg text-sm font-medium text-muted-foreground">Video hazırlanıyor…</div>
      ) : (
        <video
          ref={ref}
          src={state.src}
          poster={poster}
          controls
          playsInline
          preload="metadata"
          aria-label={title}
          className="aspect-video w-full rounded-lg border border-border bg-black"
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            const at = resumeAt(readResume(resumeKey), v.duration);
            if (at) v.currentTime = at;
            v.playbackRate = speed;
            // The student already pressed play on the cover; if the browser still refuses, its own play button is there.
            v.play().catch(() => undefined);
          }}
          onTimeUpdate={(e) => { if (Math.abs(e.currentTarget.currentTime - saved.current) >= 3) remember(e.currentTarget); }}
          onPause={(e) => { if (!e.currentTarget.ended) remember(e.currentTarget); }}
          onEnded={() => writeResume(resumeKey, null)}
          onRateChange={(e) => setSpeed(e.currentTarget.playbackRate)}
          onError={() => setState({ status: "error" })}
        />
      )}
      <div className="mt-2 grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" disabled={state.status !== "ready"} onClick={() => jump(-10)}><RotateCcw className="size-4" /> 10 sn geri</Button>
          <Button type="button" variant="outline" disabled={state.status !== "ready"} onClick={() => jump(10)}>10 sn ileri <RotateCw className="size-4" /></Button>
        </div>
        <div role="group" aria-label="Oynatma hızı" className="grid grid-cols-5 gap-1 sm:justify-self-end">
          {PLAYBACK_SPEEDS.map((value) => (
            <Button key={value} type="button" variant={speed === value ? "default" : "ghost"} aria-pressed={speed === value} className="px-2 tabular-nums" onClick={() => pick(value)}>{String(value).replace(".", ",")}x</Button>
          ))}
        </div>
      </div>
    </div>
  );
}
