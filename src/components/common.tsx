import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import summitLight from "@/assets/rotanet-summit-light.webp.asset.json";
import summitDark from "@/assets/rotanet-summit-dark.webp.asset.json";
import summitIcon from "@/assets/rotanet-summit-icon-full.webp.asset.json";

export function Logo({ className, variant = "icon", dark = false }: { className?: string; variant?: "icon" | "horizontal"; dark?: boolean }) {
  if (variant === "icon") {
    return <img src={summitIcon.url} alt="Rotanet" width={720} height={720} fetchPriority="high" className={`shrink-0 rounded-lg object-contain ${className ?? "size-9"}`} />;
  }
  return (
    <span role="img" aria-label="Rotanet" className={`block shrink-0 overflow-hidden rounded-lg ${className ?? "w-48"}`}>
      {!dark ? <img src={summitLight.url} alt="" width={1245} height={363} fetchPriority="high" className="h-auto w-full object-contain dark:hidden" /> : null}
      <img src={summitDark.url} alt="" width={1245} height={363} fetchPriority={dark ? "high" : "low"} className={`h-auto w-full object-contain ${dark ? "" : "hidden dark:block"}`} />
    </span>
  );
}

export function UserAvatar({ src, name, className }: { src: string | null | undefined; name: string; className?: string }) {
  const initial = (name.trim()[0] ?? "?").toLocaleUpperCase("tr-TR");
  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary font-semibold text-secondary-foreground ${className ?? "size-9 text-sm"}`}>
      {src ? <img src={src} alt="" className="size-full object-cover" loading="lazy" referrerPolicy="no-referrer" /> : initial}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-border px-6 py-10 text-center">
      <span className="flex size-11 items-center justify-center rounded-xl border border-border bg-card text-primary">
        <Icon className="size-5" />
      </span>
      <h3 className="mt-4 text-base font-semibold">{title}</h3>
      {text ? <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

/** Skeleton blocks instead of a spinner; the label stays for screen readers. */
export function LoadingState({ label = "Yükleniyor…" }: { label?: string }) {
  return (
    <div role="status" className="space-y-3 py-1">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="skeleton h-5 w-2/5 rounded-md" />
      <div aria-hidden="true" className="skeleton h-20 rounded-2xl" />
      <div aria-hidden="true" className="skeleton h-20 rounded-2xl opacity-60" />
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/5 px-6 py-8 text-center">
      <p className="text-sm font-medium">Bir şeyler ters gitti.</p>
      <p className="mt-1 text-sm text-muted-foreground">{message ?? "Veriler yüklenemedi."}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          Tekrar dene
        </Button>
      ) : null}
    </div>
  );
}

export function Pager({ page, total, pageSize, onPage }: { page: number; total: number; pageSize: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav aria-label="Sayfalama" className="mt-6 flex items-center justify-center gap-3">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Önceki
      </Button>
      <span className="text-sm text-muted-foreground">
        Sayfa {page} / {pages}
      </span>
      <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Sonraki
      </Button>
    </nav>
  );
}
