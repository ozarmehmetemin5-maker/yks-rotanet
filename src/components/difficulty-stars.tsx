import { Star } from "lucide-react";
import { DIFFICULTIES, type Difficulty } from "@/lib/constants";

export function DifficultyStars({ value }: { value: string | null }) {
  const level = DIFFICULTIES.find((d) => d.key === value);
  if (!level) return null;
  return (
    <span role="img" aria-label={`Zorluk: ${level.stars}/5 yıldız · ${level.label}`} title={level.label} className="inline-flex items-center gap-0.5 rounded-full bg-muted px-2 py-1">
      {DIFFICULTIES.map((d) => <Star key={d.key} aria-hidden="true" className={`size-3.5 ${d.stars <= level.stars ? "fill-primary text-primary" : "text-muted-foreground/40"}`} />)}
      <span aria-hidden="true" className="ml-1 text-xs text-muted-foreground">{level.stars}/5</span>
    </span>
  );
}

export function DifficultyPicker({ value, onChange, label, emptyLabel = "Belirtilmedi", disabled = false }: {
  value: Difficulty | "";
  onChange: (value: Difficulty | "") => void;
  label: string;
  emptyLabel?: string;
  disabled?: boolean;
}) {
  const level = DIFFICULTIES.find((d) => d.key === value);
  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-1.5">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap items-center gap-1">
        {DIFFICULTIES.map((d) => (
          <button key={d.key} type="button" aria-label={`${d.stars} yıldız · ${d.label}`} aria-pressed={value === d.key} onClick={() => onChange(d.key)}
            className={`inline-flex size-10 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 ${value === d.key ? "border-primary bg-primary/10" : "border-transparent hover:bg-muted"}`}>
            <Star aria-hidden="true" className={`size-6 ${d.stars <= (level?.stars ?? 0) ? "fill-primary text-primary" : "text-muted-foreground/50"}`} />
          </button>
        ))}
        <button type="button" onClick={() => onChange("")} aria-pressed={value === ""} className="rounded-lg px-2 py-2 text-xs text-muted-foreground underline focus-visible:outline-2 focus-visible:outline-ring">{emptyLabel}</button>
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">{level ? `${level.stars}/5 yıldız · ${level.label}` : emptyLabel}</p>
    </fieldset>
  );
}