import { Link } from "@tanstack/react-router";
import { Bookmark, CheckCircle2, Heart, ImageOff, Link2, MessageCircle, Search } from "lucide-react";
import { toast } from "sonner";
import type { QuestionItem } from "@/lib/data";
import { DIFFICULTIES, googleSearchUrl, subjectLabel, timeAgo } from "@/lib/constants";
import { useReactions, useToggleReaction } from "@/hooks/use-reactions";
import { useAuth } from "@/hooks/use-auth";
import { UserAvatar } from "./common";
import { OfficialBadge } from "./official-badge";
import { CardSolutions } from "./card-solutions";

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
  const name = q.author?.display_name || q.author?.username || "kullanıcı";

  const needLogin = (what: string) => {
    if (user) return false;
    toast.message(`${what} için giriş yapmalısın.`);
    return true;
  };

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-card transition-shadow hover:shadow-lg motion-reduce:transition-none">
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
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input type="checkbox" className="size-4 accent-primary" checked={selected ?? false} onChange={(e) => onSelect(q.id, e.target.checked)} />
            Seç
          </label>
        ) : q.status === "draft" ? (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Taslak</span>
        ) : null}
      </header>

      <Link to="/soru/$id" params={{ id: q.id }} className="block bg-muted" aria-label={q.title}>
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

      <div className="flex flex-1 flex-col gap-2.5 px-4 pb-4 pt-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {q.is_official ? <OfficialBadge /> : null}
          <span className="rounded-full bg-primary px-2 py-0.5 font-semibold text-primary-foreground">{q.exam_type}</span>
          <span className="rounded-full bg-secondary px-2 py-0.5 font-medium text-secondary-foreground">{subjectLabel(q.subject)}</span>
          {q.difficulty ? <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{DIFFICULTIES.find((d) => d.key === q.difficulty)?.label ?? q.difficulty}</span> : null}
          {q.topic ? <span className="truncate rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{q.topic.name}</span> : null}
          {q.solution_count > 0 ? (
            <span className="inline-flex items-center gap-1 text-sky">
              <CheckCircle2 className="size-3.5" /> Çözümlü
            </span>
          ) : null}
        </div>
        <Link to="/soru/$id" params={{ id: q.id }} className="line-clamp-2 text-sm font-semibold leading-snug hover:underline">
          {q.title}
        </Link>
        <div className="mt-auto flex items-center gap-1 pt-1 text-sm text-muted-foreground">
          <button
            type="button"
            aria-label={liked ? "Beğeniyi kaldır" : "Beğen"}
            aria-pressed={liked}
            disabled={like.isPending}
            onClick={() => !needLogin("Beğenmek") && like.mutate({ questionId: q.id, active: liked })}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 hover:bg-muted"
          >
            <Heart className={`size-[18px] ${liked ? "fill-like text-like" : ""}`} /> {q.like_count}
          </button>
          <Link to="/soru/$id" params={{ id: q.id }} hash="yorumlar" aria-label="Yorumlar" className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 hover:bg-muted">
            <MessageCircle className="size-[18px]" /> {q.comment_count}
          </Link>
          <button type="button" aria-label="Bağlantıyı kopyala" onClick={() => void copyQuestionLink(q.id)} className="rounded-full p-1.5 hover:bg-muted">
            <Link2 className="size-[18px]" />
          </button>
          <a
            href={googleSearchUrl(q.title, q.description)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Google'da ara"
            className="rounded-full p-1.5 hover:bg-muted"
          >
            <Search className="size-[18px]" />
          </a>
          <button
            type="button"
            aria-label={saved ? "Kaydedilenlerden çıkar" : "Kaydet"}
            aria-pressed={saved}
            disabled={save.isPending}
            onClick={() => !needLogin("Kaydetmek") && save.mutate({ questionId: q.id, active: saved })}
            className="ml-auto rounded-full p-1.5 hover:bg-muted"
          >
            <Bookmark className={`size-[18px] ${saved ? "fill-primary text-primary" : ""}`} />
          </button>
        </div>
        <CardSolutions questionId={q.id} />
      </div>
    </article>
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
