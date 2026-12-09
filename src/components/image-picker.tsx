import { useRef } from "react";
import { ArrowDown, ArrowUp, Camera, ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { validateImage } from "@/lib/image-rules";
import { Button } from "@/components/ui/button";

export type PickedImage = { key: string; file: File | null; path: string | null; preview: string };

export function pickedFromFiles(files: FileList | null, room: number): PickedImage[] {
  const out: PickedImage[] = [];
  for (const file of Array.from(files ?? [])) {
    const problem = validateImage(file);
    if (problem) {
      toast.error(`${file.name}: ${problem}`);
      continue;
    }
    if (out.length >= room) {
      toast.error("Görsel sınırına ulaşıldı.");
      break;
    }
    out.push({ key: crypto.randomUUID(), file, path: null, preview: URL.createObjectURL(file) });
  }
  return out;
}

export function ImagePicker({ label, images, max, onChange }: { label: string; images: PickedImage[]; max: number; onChange: (next: PickedImage[]) => void }) {
  const galleryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const add = (files: FileList | null) => {
    const added = pickedFromFiles(files, max - images.length);
    if (added.length) onChange([...images, ...added]);
  };
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    const a = images[i];
    const b = images[j];
    if (!a || !b) return;
    const next = [...images];
    next[i] = b;
    next[j] = a;
    onChange(next);
  };

  return (
    <div>
      <input ref={galleryRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden aria-label={`${label} seç`} onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      {images.length > 0 ? (
        <ul className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map((im, i) => (
            <li key={im.key} className="overflow-hidden rounded-xl border border-border bg-muted">
              <img src={im.preview} alt={`${label} ${i + 1} önizleme`} className="aspect-[4/3] w-full object-contain" />
              <div className="flex items-center justify-between gap-1 bg-card px-1.5 py-1">
                <span className="text-xs text-muted-foreground">{i + 1}.</span>
                <span className="flex">
                  <Button type="button" variant="ghost" size="icon" className="size-8" disabled={i === 0} aria-label="Öne al" onClick={() => move(i, -1)}>
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="size-8" disabled={i === images.length - 1} aria-label="Sona al" onClick={() => move(i, 1)}>
                    <ArrowDown className="size-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Görseli kaldır" onClick={() => onChange(images.filter((x) => x.key !== im.key))}>
                    <X className="size-4" />
                  </Button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={images.length >= max} onClick={() => galleryRef.current?.click()}>
          <ImagePlus className="size-4" /> Galeriden seç
        </Button>
        <Button type="button" variant="outline" disabled={images.length >= max} onClick={() => cameraRef.current?.click()}>
          <Camera className="size-4" /> Fotoğraf çek
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">JPG, PNG veya WEBP · en fazla 5 MB · en çok {max} görsel</p>
    </div>
  );
}
