import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/common";

/** Short link of a question (printed on videos and QR codes): /s/abc1234 opens the question page. */
export const Route = createFileRoute("/s/$kod")({
  staticData: { sitemap: false },
  loader: async ({ params }) => {
    const code = params.kod.toLowerCase();
    if (!/^[a-z0-9]{4,12}$/.test(code)) throw notFound();
    const { data } = await supabase.from("questions").select("id").eq("short_code", code).maybeSingle();
    if (!data) throw notFound();
    throw redirect({ to: "/soru/$id", params: { id: data.id } });
  },
  head: () => ({ meta: [{ title: "Soru – Rotanet" }, { name: "robots", content: "noindex" }] }),
  errorComponent: () => <ErrorState message="Kısa link açılamadı. Lütfen tekrar dene." />,
  notFoundComponent: () => (
    <div className="mx-auto max-w-sm rounded-2xl border border-border bg-card p-6 text-center shadow-card">
      <p className="font-semibold">Bu kısa linke ait bir soru bulunamadı.</p>
      <p className="mt-1 text-sm text-muted-foreground">Soru silinmiş ya da link eksik yazılmış olabilir.</p>
      <Button asChild className="mt-4"><Link to="/kesfet">Sorulara göz at</Link></Button>
    </div>
  ),
  component: () => null,
});
