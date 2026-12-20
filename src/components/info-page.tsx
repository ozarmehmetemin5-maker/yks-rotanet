import type { ReactNode } from "react";

/** Shared layout of the footer pages: one readable column of plain text. */
export function InfoPage({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      <p className="mt-2 text-base text-muted-foreground">{lead}</p>
      <div className="mt-8 space-y-7 text-[15px] leading-relaxed [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_li]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5">{children}</div>
    </article>
  );
}

export function infoHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} – Rotanet` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} – Rotanet` },
      { property: "og:description", content: description },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  };
}
