import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Lightbulb } from "lucide-react";
import { fetchTopics } from "@/lib/data";
import { isScene, SCENES, type SceneKey } from "@/lib/atelier";
import { CalculusScene, FunctionScene, LineScene } from "@/components/atelier-scenes";

export const Route = createFileRoute("/atolye")({
  staticData: { sitemap: true },
  validateSearch: (s: Record<string, unknown>): { sahne?: SceneKey } => {
    const v = s["sahne"];
    return isScene(v) ? { sahne: v } : {};
  },
  head: () => ({
    meta: [
      { title: "Görsel Atölye – Etkileşimli YKS sahneleri | Rotanet" },
      { name: "description", content: "Kendi denklemini yazarak fonksiyon grafiklerini, türevi, integral alanını ve analitik geometriyi görsel olarak keşfet." },
      { property: "og:title", content: "Görsel Atölye – Rotanet" },
      { property: "og:description", content: "Kendi denklemini yaz; fonksiyon grafiği, türev, integral alanı ve analitik geometri sahnelerini keşfet." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AtelierPage,
});

function AtelierPage() {
  const { sahne } = Route.useSearch();
  const scene = SCENES.find((x) => x.key === sahne) ?? SCENES[0];
  // Topic links are a convenience: without the list they fall back to exam + subject.
  const topics = useQuery({ queryKey: ["topics"], queryFn: fetchTopics });
  if (!scene) return null;

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Görsel Atölye</h1>
      <p className="mt-1 text-sm text-muted-foreground">Denklemini ve değerlerini kendin yaz, ne olduğunu kendin keşfet.</p>

      <nav aria-label="Sahneler" className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SCENES.map((x) => {
          const active = x.key === scene.key;
          return (
            <Link
              key={x.key}
              to="/atolye"
              search={{ sahne: x.key }}
              aria-current={active ? "page" : undefined}
              className={`rounded-2xl border px-4 py-3 text-sm font-semibold transition-colors ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/50"}`}
            >
              {x.tab}
            </Link>
          );
        })}
      </nav>

      <section className="mt-5 rounded-3xl border border-border bg-card p-4 shadow-card sm:p-6">
        <h2 className="text-xl font-bold tracking-tight">{scene.title}</h2>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">{scene.intro}</p>
        {scene.key === "fonksiyon" ? <FunctionScene /> : scene.key === "turev" || scene.key === "integral" ? <CalculusScene key={scene.key} mode={scene.key} /> : <LineScene />}
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <section className="min-w-0 rounded-3xl border border-primary/20 bg-accent/60 p-5">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Lightbulb className="size-5 shrink-0 text-primary" /> Keşif notu
          </h2>
          <p className="mt-2 text-sm leading-relaxed">{scene.note}</p>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
            {scene.tries.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>

        <section className="min-w-0 rounded-3xl border border-border bg-card p-5">
          <h2 className="text-base font-bold">İlgili sorular</h2>
          <ul className="mt-3 space-y-2">
            {scene.links.map((l) => {
              const topic = topics.data?.find((t) => t.exam_type === l.exam && t.subject === l.subject && t.name === l.topic);
              return (
                <li key={l.label}>
                  <Link
                    to="/kesfet"
                    search={{ sinav: l.exam, ders: l.subject, ...(topic ? { konu: topic.id } : {}) }}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-border px-3 py-2.5 text-sm font-medium transition-colors hover:border-primary/50 hover:bg-accent"
                  >
                    <span className="min-w-0 truncate">{l.label}</span>
                    <ArrowRight className="size-4 shrink-0 text-primary" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
