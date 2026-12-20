import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchSolutions } from "@/lib/data";
import { Button } from "./ui/button";
import { ErrorState, LoadingState } from "./common";
import { MathText } from "./math-text";
import { SolutionVideos } from "./solution-video";

export function CardSolutions({ questionId }: { questionId: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const solutions = useQuery({ queryKey: ["question", questionId, "solutions"], queryFn: () => fetchSolutions(questionId), enabled: open });
  return <div className="border-t border-border pt-2">
    <Button size="sm" variant="outline" className="w-full" aria-expanded={open} aria-controls={id} onClick={() => setOpen((prev) => !prev)}>{open ? "Çözümü gizle" : "Çözümü göster"}</Button>
    {open ? <div id={id} className="mt-3 space-y-3">
      {solutions.isPending ? <LoadingState /> : solutions.isError ? <ErrorState message={solutions.error.message} onRetry={() => void solutions.refetch()} /> : solutions.data.length === 0 ? <p className="text-sm text-muted-foreground">Bu soruya henüz çözüm eklenmemiş.</p> : solutions.data.map((solution, i) => <section key={solution.id}>
        <h3 className="text-sm font-semibold">Çözüm {i + 1}</h3>
        {solution.video_path || solution.youtube_id ? <div className="mt-2"><SolutionVideos videoPath={solution.video_path} youtubeId={solution.youtube_id} title={`Çözüm ${i + 1}`} /></div> : null}
        <ol className="mt-2 space-y-2">{solution.steps.map((step, index) => <li key={step.id} className="space-y-1 text-sm">
          <span className="font-semibold">{index + 1}. adım</span>
          {step.content ? <MathText text={step.content} className="text-sm" /> : null}
          {step.imageUrl ? <img src={step.imageUrl} alt={`Çözüm ${i + 1}, ${index + 1}. adım görseli`} loading="lazy" className="max-h-64 w-full rounded-lg object-contain" /> : null}
        </li>)}</ol>
      </section>)}
    </div> : null}
  </div>;
}