import { BadgeCheck } from "lucide-react";

export function OfficialBadge() {
  return <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs font-bold text-primary-foreground"><BadgeCheck className="size-4" aria-hidden="true" />Resmi Soru</span>;
}