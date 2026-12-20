import { askToJoin } from "./join-dialog";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bookmark, CheckCircle2, Heart, ImageOff, Link2, MessageCircle, Search } from "lucide-react";
import { toast } from "sonner";
import type { QuestionItem } from "@/lib/data";
import { googleSearchUrl, subjectLabel, timeAgo } from "@/lib/constants";
import { useReactions, useToggleReaction } from "@/hooks/use-reactions";
import { useAuth } from "@/hooks/use-auth";
import { UserAvatar } from "./common";
import { OfficialBadge } from "./official-badge";
import { CardSolutions } from "./card-solutions";
import { DifficultyStars } from "./difficulty-stars";

export async function copyQuestionLink(id: string) {
  const url = `${window.location.origin}/soru/${id}`;
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Bağlantı kopyalandı.");
  } catch {
    toast.message("Bağlantı: " + url);
  }
}

export function QuestionCard({
  q,
  priority,
  selected,
  onSelect,
}: {
  q: QuestionItem;
  priority?: boolean;
  selected?: boolean;
  onSelect?: (id: string, next: boolean) => void;
}) {
  const { user } = useAuth();
  const reactions = useReactions();
  const like = useToggleReaction("likes");
  const save = useToggleReaction("bookmarks");
  const liked = reactions.data?.likes.has(q.id) ?? false;
  const saved = reactions.data?.bookmarks.has(q.id) ?? false;
  const cover = q.images[0];
  const [tapped, setTapped] = useState<"like" | "save" | null>(null);
  const name = q.author?.display_name || q.author?.username || "kullanıcı";

  const needLogin = (what: string) => {
    if (user) return false;
    askToJoin(what);
    return true;
  };

  const act = "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

  return (
    <article className="lift flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-3">
        {q.author ? (
          <Link to="/u/$username" params={{ username: q.author.username }} className="flex min-w-0 items-center gap-2">
            <UserAvatar src={q.author.avatarSrc} name={name} className="size-8 text-xs" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">@{q.author.username}</span>
              <span className="block truncate text-xs text-muted-foreground">{timeAgo(q.created_at)}</span>
            </span>
          </Link>
        ) : (
          <span className="text-sm text-muted-foreground">Bilinmeyen kullanıcı</span>
        )}
        {onSelect ? (
          <label className="flex min-h-11 items-center gap-1.5 text-xs text-muted-foreground">
            <input type="checkbox" className="size-4 accent-primary" checked={selected ?? false} onChange={(e) => onSelect(q.id, e.target.checked)} />
            Seç
          </label>
        ) : q.status === "draft" ? (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Taslak</span>
        ) : null}
      </header>

      <Link to="/soru/$id" params={{ id: q.id }} className="block border-y border-border bg-muted" aria-label={q.title}>
        {cover?.url ? (
          <img
            src={cover.url}
            alt={q.title}
            width={800}
            height={600}
            className="aspect-[4/3] w-full object-contain"
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
          />
        ) : (
          <div className="flex aspect-[4/3] w-full items-center justify-center text-muted-foreground">
            <ImageOff className="size-8" />
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col gap-2 px-4 pb-2 pt-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {q.is_official ? <OfficialBadge /> : null}
          <span className="rounded-md border border-primary/50 px-2 py-0.5 font-semibold text-primary">{subjectLabel(q.subject)}</span>
          <span className="rounded-md bg-secondary px-2 py-0.5 font-semibold text-secondary-foreground">{q.exam_type}</span>
          <DifficultyStars value={q.difficulty} />
          {q.solution_count > 0 ? (
            <span className="inline-flex items-center gap-1 font-medium text-success">
              <CheckCircle2 className="size-3.5" /> Çözümlü
            </span>
          ) : null}
        </div>
        {q.topic ? <p className="truncate text-xs text-muted-foreground">Konu: {q.topic.name}</p> : null}
        <Link to="/soru/$id" params={{ id: q.id }} className="line-clamp-2 text-[15px] font-semibold leading-snug hover:underline">
          {q.title}
        </Link>
        <div className="-mx-2 mt-auto flex items-center border-t border-border pt-1">
          <button
            type="button"
            aria-label={liked ? "Beğeniyi kaldır" : "Beğen"}
            aria-pressed={liked}
            disabled={like.isPending}
            onClick={() => {
              if (needLogin("Beğenmek")) return;
              setTapped("like");
              like.mutate({ questionId: q.id, active: liked });
            }}
            className={`${act} ${liked ? "text-like hover:text-like" : ""}`}
          >
            <Heart className={`size-[18px] ${liked ? "fill-like" : ""} ${tapped === "like" && liked ? "animate-tap" : ""}`} /> {q.like_count}
          </button>
          <Link to="/soru/$id" params={{ id: q.id }} hash="yorumlar" aria-label="Yorumlar" className={act}>
            <MessageCircle className="size-[18px]" /> {q.comment_count}
          </Link>
          <button
            type="button"
            aria-label={saved ? "Kaydedilenlerden çıkar" : "Kaydet"}
            aria-pressed={saved}
            disabled={save.isPending}
            onClick={() => {
              if (needLogin("Kaydetmek")) return;
              setTapped("save");
              save.mutate({ questionId: q.id, active: saved });
            }}
            className={`${act} ${saved ? "text-primary hover:text-primary" : ""}`}
          >
            <Bookmark className={`size-[18px] ${saved ? "fill-primary" : ""} ${tapped === "save" && saved ? "animate-tap" : ""}`} /> {q.bookmark_count}
          </button>
          <button type="button" aria-label="Bağlantıyı kopyala" onClick={() => void copyQuestionLink(q.id)} className={`${act} ml-auto`}>
            <Link2 className="size-[18px]" />
          </button>
          <a href={googleSearchUrl(q.title, q.description)} target="_blank" rel="noopener noreferrer" aria-label="Google'da ara" className={act}>
            <Search className="size-[18px]" />
          </a>
        </div>
        <CardSolutions questionId={q.id} />
      </div>
    </article>
  );
}

/** Placeholder cards with the same shape as real ones, so the page does not jump. */
export function QuestionGridSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div role="status" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <span className="sr-only">Sorular yükleniyor…</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} aria-hidden="true" className={`overflow-hidden rounded-2xl border border-border bg-card ${i ? "hidden sm:block" : ""}`}>
          <div className="flex items-center gap-2 px-4 py-3"><div className="skeleton size-8 rounded-full" /><div className="skeleton h-3 w-28 rounded" /></div>
          <div className="skeleton aspect-[4/3] w-full" />
          <div className="space-y-2 p-4"><div className="skeleton h-3 w-1/2 rounded" /><div className="skeleton h-4 w-4/5 rounded" /><div className="skeleton h-8 w-full rounded-lg" /></div>
        </div>
      ))}
    </div>
  );
}

export function QuestionGrid({
  items,
  selected,
  onSelect,
  priorityFirst,
}: {
  items: QuestionItem[];
  selected?: Set<string>;
  onSelect?: (id: string, next: boolean) => void;
  priorityFirst?: boolean;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((q, i) => (
        <QuestionCard key={q.id} q={q} priority={priorityFirst === true && i === 0} {...(onSelect ? { onSelect, selected: selected?.has(q.id) ?? false } : {})} />
      ))}
    </div>
  );
}
