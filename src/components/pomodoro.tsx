import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Coffee, Pause, Play, RotateCcw, Timer } from "lucide-react";
import { runPomodoro } from "@/lib/data";
import { clock, POMODORO_BREAK, POMODORO_WORK, pomodoroRemaining, type PomodoroAction } from "@/lib/study";
import { Button } from "./ui/button";
import { CARD, useStudyRefresh } from "./study-panels";
import { useConfirmation } from "./confirmation";

export function Pomodoro({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const refresh = useStudyRefresh();
  const confirmation = useConfirmation();
  const key = ["study", "pomodoro", userId];
  const timer = useQuery({ queryKey: key, queryFn: () => runPomodoro(), refetchInterval: (q) => q.state.data?.status === "running" ? 30_000 : false });
  const [work, setWork] = useState(25);
  const [rest, setRest] = useState(5);
  const [now, setNow] = useState(0);
  const completed = useRef("");
  const synced = useRef("");
  const action = useMutation({
    mutationFn: ({ command, minutes = work, phase = "work" }: { command: PomodoroAction; minutes?: number; phase?: "work" | "break" }) => runPomodoro(command, minutes, phase),
    onSuccess: (data) => { qc.setQueryData(key, data); },
  });
  const data = timer.data;

  useEffect(() => {
    if (!data) return;
    const serverTime = Date.parse(data.server_now);
    const received = performance.now();
    const tick = () => setNow(serverTime + performance.now() - received);
    tick();
    const interval = window.setInterval(tick, 1000);
    const visible = () => { if (document.visibilityState === "visible") { tick(); void timer.refetch(); } };
    document.addEventListener("visibilitychange", visible);
    return () => { window.clearInterval(interval); document.removeEventListener("visibilitychange", visible); };
  }, [data]);

  const remaining = data ? pomodoroRemaining(data, now || Date.parse(data.server_now)) : work * 60;
  useEffect(() => {
    if (!data || data.status !== "running" || remaining > 0 || synced.current === data.server_now) return;
    synced.current = data.server_now;
    void timer.refetch();
  }, [data, remaining]);
  useEffect(() => {
    if (!data || data.status !== "done" || data.phase !== "work" || completed.current === data.session_id) return;
    completed.current = data.session_id;
    void refresh();
    void qc.invalidateQueries({ queryKey: ["profile"] });
    void qc.invalidateQueries({ queryKey: ["notifications"] });
  }, [data]);

  const active = data?.status === "running" || data?.status === "paused";
  const busy = action.isPending || timer.isFetching;
  const done = data?.status === "done";
  const isBreak = data?.phase === "break" && data.status !== "idle";
  const duration = active || done ? data.duration_seconds : work * 60;
  const display = active || done ? remaining : work * 60;
  const progress = Math.max(0, Math.min(100, (1 - display / duration) * 100));
  return (
    <section className={`${CARD} ${done && !isBreak ? "border-success/40 bg-success/5" : ""}`} aria-label="Pomodoro">
      {confirmation.dialog}
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-bold"><Timer className="size-5 text-primary" />Pomodoro</h2>
          <p className="mt-1 text-sm text-muted-foreground">Tek bir işe odaklan. Tamamlanan çalışma süren Arena’ya otomatik eklenir; molalar sayılmaz.</p>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
            <div role="group" aria-label="Çalışma aralığı" className="flex items-center gap-1">
              <span className="mr-1 text-xs text-muted-foreground">Çalışma</span>
              {POMODORO_WORK.map((m) => <Button key={m} size="sm" variant={work === m ? "secondary" : "ghost"} aria-pressed={work === m} disabled={active || busy} onClick={() => setWork(m)}>{m} dk</Button>)}
            </div>
            <div role="group" aria-label="Mola aralığı" className="flex items-center gap-1">
              <span className="mr-1 text-xs text-muted-foreground">Mola</span>
              {POMODORO_BREAK.map((m) => <Button key={m} size="sm" variant={rest === m ? "secondary" : "ghost"} aria-pressed={rest === m} disabled={active || busy} onClick={() => setRest(m)}>{m} dk</Button>)}
            </div>
          </div>
        </div>
        <div className="sm:min-w-60">
          <p role="status" className="flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground">
            {done ? <Check className="size-4 text-success" /> : isBreak ? <Coffee className="size-4" /> : null}
            {timer.isPending ? "Sayaç hazırlanıyor" : done ? isBreak ? "Mola bitti. Hazırsan devam et." : `${data.duration_seconds / 60} dk Arena’ya eklendi.` : data?.status === "paused" ? "Duraklatıldı" : isBreak ? "Mola zamanı" : "Çalışma zamanı"}
          </p>
          <p className={`my-2 text-center text-5xl font-bold tabular-nums tracking-tight ${done && !isBreak ? "text-success" : "text-foreground"}`} aria-label="Kalan süre" data-testid="pomodoro-clock">{clock(display)}</p>
          <div role="progressbar" aria-label="Pomodoro ilerlemesi" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className={done && !isBreak ? "h-full bg-success" : "h-full bg-primary"} style={{ width: `${progress}%` }} />
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {active ? <>
              <Button disabled={busy} onClick={() => action.mutate({ command: data.status === "paused" ? "resume" : "pause" })}>{data.status === "paused" ? <Play className="size-4" /> : <Pause className="size-4" />}{data.status === "paused" ? "Devam et" : "Duraklat"}</Button>
              <Button variant="outline" disabled={busy} aria-label="Sayacı sıfırla" onClick={() => confirmation.ask({ title: "Sayaç sıfırlansın mı?", description: "Tamamlanmamış aralık kaydedilmez. Önceki çalışma kayıtların korunur.", confirmLabel: "Evet, sıfırla", onConfirm: () => action.mutateAsync({ command: "reset" }) })}><RotateCcw className="size-4" /></Button>
            </> : <>
              <Button disabled={busy || !data} onClick={() => action.mutate({ command: "start" })}><Play className="size-4" />{done ? "Yeni çalışma başlat" : "Çalışmayı başlat"}</Button>
              {done && !isBreak ? <Button variant="outline" disabled={busy} onClick={() => action.mutate({ command: "start", minutes: rest, phase: "break" })}><Coffee className="size-4" />Mola başlat</Button> : null}
            </>}
          </div>
        </div>
      </div>
      {timer.isError || action.isError ? <div role="alert" className="mt-3 text-sm text-destructive">{action.error?.message ?? timer.error?.message}<Button variant="ghost" onClick={() => { action.reset(); void timer.refetch(); }}>Tekrar dene</Button></div> : null}
      <p className="mt-4 text-xs text-muted-foreground">Yenilesen de sayacın korunur. Süre bittiğinde kayıt, Arena açıkken veya yeniden açtığında tamamlanır. Mola kendiliğinden başlamaz.</p>
    </section>
  );
}