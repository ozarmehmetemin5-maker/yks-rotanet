import { useEffect, useState } from "react";

const EVENT = "rotanet:points";

/** Shows a short "+10 puan" pill; call it right after the student earns points. */
export function showPoints(points: number) {
  if (points > 0 && typeof window !== "undefined") window.dispatchEvent(new CustomEvent<number>(EVENT, { detail: points }));
}

/** Mounted once in the app shell. */
export function PointsFloat() {
  const [burst, setBurst] = useState<{ id: number; points: number } | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onPoints = (e: Event) => {
      const points = e instanceof CustomEvent && typeof e.detail === "number" ? e.detail : 0;
      if (!points) return;
      clearTimeout(timer);
      setBurst({ id: Date.now(), points });
      timer = setTimeout(() => setBurst(null), 1300);
    };
    window.addEventListener(EVENT, onPoints);
    return () => { window.removeEventListener(EVENT, onPoints); clearTimeout(timer); };
  }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-28 z-[70] lg:bottom-12">
      {burst ? <span key={burst.id} data-testid="points-float" className="animate-rise absolute left-1/2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground shadow-glow">+{burst.points} puan</span> : null}
    </div>
  );
}
