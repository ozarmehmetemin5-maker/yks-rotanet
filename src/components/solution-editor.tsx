import { useRef } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { removeImages, removeVideos, uploadImage, uploadVideo } from "@/lib/storage";
import { parseYoutubeId } from "@/lib/video-rules";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { pickedFromFiles, type PickedImage } from "./image-picker";
import { emptyVideo, hasVideo, VideoField, type VideoDraft } from "./solution-video";

export type StepDraft = { key: string; content: string; image: PickedImage | null };

export const MAX_STEPS = 12;

export function newStep(): StepDraft {
  return { key: crypto.randomUUID(), content: "", image: null };
}

export function filledSteps(steps: StepDraft[]): StepDraft[] {
  return steps.filter((s) => s.content.trim() || s.image);
}

/** A solution may be steps, a video, or both. */
export function hasSolutionContent(steps: StepDraft[], video: VideoDraft): boolean {
  return filledSteps(steps).length > 0 || hasVideo(video);
}

/** Uploads step images and stores a solution with its steps. Cleans up when a later write fails. */
export async function saveSolution(userId: string, questionId: string, steps: StepDraft[], video: VideoDraft = emptyVideo()): Promise<void> {
  const filled = filledSteps(steps);
  if (!hasSolutionContent(steps, video)) return;
  const youtubeId = video.youtube.trim() ? parseYoutubeId(video.youtube) : null;
  if (video.youtube.trim() && !youtubeId) throw new Error("YouTube linki tanınmadı. Videonun adres çubuğundaki linki yapıştır.");
  const uploaded: string[] = [];
  let videoPath: string | null = null;
  let solutionId: string | null = null;
  try {
    if (video.file) videoPath = await uploadVideo(userId, video.file);
    const rows: Array<{ position: number; content: string | null; image_path: string | null }> = [];
    for (const [i, s] of filled.entries()) {
      let path: string | null = null;
      if (s.image?.file) {
        path = await uploadImage(userId, "cozum", s.image.file);
        uploaded.push(path);
      }
      rows.push({ position: i, content: s.content.trim() || null, image_path: path });
    }
    const sol = await supabase.from("solutions").insert({ question_id: questionId, user_id: userId, video_path: videoPath, youtube_id: youtubeId }).select("id").single();
    if (sol.error) throw new Error(sol.error.message);
    solutionId = sol.data.id;
    const sid = sol.data.id;
    if (rows.length > 0) {
      const res = await supabase.from("solution_steps").insert(rows.map((r) => ({ ...r, solution_id: sid })));
      if (res.error) throw new Error(res.error.message);
    }
  } catch (e) {
    if (solutionId) await supabase.from("solutions").delete().eq("id", solutionId);
    await removeImages(uploaded);
    if (videoPath) await removeVideos([videoPath]);
    throw e;
  }
}

function StepRow({ step, index, count, onChange, onMove, onRemove }: { step: StepDraft; index: number; count: number; onChange: (s: StepDraft) => void; onMove: (dir: -1 | 1) => void; onRemove: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <li className="rounded-xl border border-border bg-background p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-semibold">{index + 1}. adım</span>
        <span className="flex">
          <Button type="button" variant="ghost" size="icon" className="size-8" disabled={index === 0} aria-label="Adımı yukarı taşı" onClick={() => onMove(-1)}>
            <ArrowUp className="size-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="size-8" disabled={index === count - 1} aria-label="Adımı aşağı taşı" onClick={() => onMove(1)}>
            <ArrowDown className="size-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Adımı sil" onClick={onRemove}>
            <Trash2 className="size-4" />
          </Button>
        </span>
      </div>
      <Textarea
        value={step.content}
        onChange={(e) => onChange({ ...step, content: e.target.value })}
        placeholder="Bu adımı açıkla. Formül için $x^2 + 1$ biçiminde yazabilirsin."
        aria-label={`${index + 1}. adım açıklaması`}
        rows={3}
        maxLength={3000}
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        aria-label={`${index + 1}. adım görseli seç`}
        onChange={(e) => {
          const [picked] = pickedFromFiles(e.target.files, 1);
          e.target.value = "";
          if (picked) onChange({ ...step, image: picked });
        }}
      />
      {step.image ? (
        <div className="mt-2 flex items-start gap-2">
          <img src={step.image.preview} alt={`${index + 1}. adım görseli önizleme`} className="max-h-40 rounded-lg border border-border object-contain" />
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ ...step, image: null })}>
            Görseli kaldır
          </Button>
        </div>
      ) : (
        <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => fileRef.current?.click()}>
          <ImagePlus className="size-4" /> Çözüm görseli ekle
        </Button>
      )}
    </li>
  );
}

export function SolutionEditor({ steps, onChange, video, onVideoChange }: { steps: StepDraft[]; onChange: (next: StepDraft[]) => void; video: VideoDraft; onVideoChange: (next: VideoDraft) => void }) {
  const move = (i: number, dir: -1 | 1) => {
    const a = steps[i];
    const b = steps[i + dir];
    if (!a || !b) return;
    const next = [...steps];
    next[i] = b;
    next[i + dir] = a;
    onChange(next);
  };
  return (
    <div>
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <StepRow
            key={s.key}
            step={s}
            index={i}
            count={steps.length}
            onChange={(ns) => onChange(steps.map((x) => (x.key === s.key ? ns : x)))}
            onMove={(dir) => move(i, dir)}
            onRemove={() => onChange(steps.filter((x) => x.key !== s.key))}
          />
        ))}
      </ol>
      <Button type="button" variant="outline" size="sm" className="mt-3" disabled={steps.length >= MAX_STEPS} onClick={() => onChange([...steps, newStep()])}>
        <Plus className="size-4" /> Adım ekle
      </Button>
      <div className="mt-4">
        <VideoField video={video} onChange={onVideoChange} />
      </div>
    </div>
  );
}
