import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, FileDown, FileJson, FolderArchive, FolderOpen, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchCollections, fetchQuestions, fetchQuestionsByIds, fetchReactionIds, PAGE_SIZE, type Collection, type QuestionItem } from "@/lib/data";
import { buildArchiveJson, buildArchiveZip, buildQuestionsPdf } from "@/lib/export";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, LoadingState, Pager } from "@/components/common";
import { ExportButton } from "@/components/export-button";
import { useConfirmation } from "@/components/confirmation";
import { ArchiveRestore } from "@/components/archive-restore";
import { QuestionGrid } from "@/components/question-card";

const TABS = [
  { key: "kaydedilenler", label: "Kaydettiklerim" },
  { key: "begenilenler", label: "Beğendiklerim" },
  { key: "paylasimlar", label: "Paylaşımlarım" },
  { key: "taslaklar", label: "Taslaklarım" },
  { key: "koleksiyonlar", label: "Koleksiyonlar" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export const Route = createFileRoute("/_authenticated/arsiv")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { sekme?: TabKey } => {
    const v = s["sekme"];
    const hit = TABS.find((t) => t.key === v);
    return hit && hit.key !== "kaydedilenler" ? { sekme: hit.key } : {};
  },
  head: () => ({
    meta: [
      { title: "Arşivim – Rotanet" },
      { name: "description", content: "Kaydettiğin, beğendiğin ve paylaştığın sorular, taslakların ve özel koleksiyonların." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Arşivim – Rotanet" },
      { property: "og:description", content: "Kişisel soru arşivin ve koleksiyonların." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ArchivePage,
});

type ListResult = { items: QuestionItem[]; total: number };

function useList(tab: TabKey, userId: string, page: number, collection: Collection | null) {
  return useQuery({
    queryKey: ["archive", "list", tab, userId, page, collection?.id ?? null, collection?.questionIds.length ?? 0],
    queryFn: async (): Promise<ListResult> => {
      if (tab === "paylasimlar") return fetchQuestions({ userId, page, status: "published" });
      if (tab === "taslaklar") return fetchQuestions({ userId, page, status: "draft" });
      const ids = tab === "koleksiyonlar" ? (collection?.questionIds ?? []) : await fetchReactionIds(tab === "kaydedilenler" ? "bookmarks" : "likes", userId);
      const items = await fetchQuestionsByIds(ids.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE));
      return { items, total: ids.length };
    },
    enabled: tab !== "koleksiyonlar" || !!collection,
  });
}

function QuestionList({ tab, userId, collection }: { tab: TabKey; userId: string; collection: Collection | null }) {
  const confirmation = useConfirmation();
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<Map<string, QuestionItem>>(new Map());
  const qc = useQueryClient();
  const list = useList(tab, userId, page, collection);
  const removeFromCollection = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!collection) return;
      const { error } = await supabase.from("collection_questions").delete().eq("collection_id", collection.id).in("question_id", ids);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      setPicked(new Map());
      toast.success("Sorular koleksiyondan çıkarıldı.");
      await qc.invalidateQueries({ queryKey: ["archive"] });
    },
    onError: (e) => toast.error(e.message),
  });

  if (list.isPending) return <LoadingState />;
  if (list.isError) return <ErrorState message={list.error.message} onRetry={() => void list.refetch()} />;
  if (list.data.items.length === 0) {
    const empty: Record<TabKey, [string, string]> = {
      kaydedilenler: ["Henüz kaydettiğin soru yok", "Bir sorudaki kaydet simgesine dokunarak buraya ekleyebilirsin."],
      begenilenler: ["Henüz beğendiğin soru yok", "Beğendiğin sorular burada toplanır."],
      paylasimlar: ["Henüz soru paylaşmadın", "Paylaştığın sorular burada görünür."],
      taslaklar: ["Taslağın yok", "Paylaşmadan önce kaydettiğin sorular burada durur."],
      koleksiyonlar: ["Bu koleksiyon boş", "Bir sorunun sayfasındaki “Koleksiyona ekle” ile soru ekleyebilirsin."],
    };
    const [title, text] = empty[tab];
    return (
      <EmptyState
        icon={Bookmark}
        title={title}
        text={text}
        action={
          <Button asChild size="sm" variant="outline">
            <Link to="/kesfet">Soruları keşfet</Link>
          </Button>
        }
      />
    );
  }
  const chosen = [...picked.values()];
  return (
    <>
      {confirmation.dialog}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">{chosen.length > 0 ? `${chosen.length} soru seçildi` : "Toplu işlem için soruları seç"}</span>
        <ExportButton key={chosen.map((c) => c.id).join(",")} label="Seçilenleri PDF yap" confirmation={{ title: "Seçilen sorular PDF yapılsın mı?", description: `${chosen.length} soru ve çözümleri tek PDF dosyasında hazırlanacak. Mevcut veriler değiştirilmez.` }} icon={<FileDown className="size-4" />} disabled={chosen.length === 0} build={() => buildQuestionsPdf(chosen, "sorukampus-secilen-sorular")} />
        {tab === "koleksiyonlar" && chosen.length > 0 ? (
          <Button variant="outline" size="sm" disabled={removeFromCollection.isPending} onClick={() => { const ids = chosen.map((c) => c.id); confirmation.ask({ title: "Seçilen sorular koleksiyondan çıkarılsın mı?", description: `${ids.length} soru “${collection?.name ?? ""}” koleksiyonundan çıkarılacak. Soruların kendisi silinmez.`, danger: true, confirmLabel: "Evet, çıkar", onConfirm: () => removeFromCollection.mutateAsync(ids) }); }}>
            Koleksiyondan çıkar
          </Button>
        ) : null}
      </div>
      <QuestionGrid
        items={list.data.items}
        selected={new Set(picked.keys())}
        onSelect={(id, next) => {
          const item = list.data.items.find((q) => q.id === id);
          setPicked((prev) => {
            const m = new Map(prev);
            if (next && item) m.set(id, item);
            else m.delete(id);
            return m;
          });
        }}
      />
      <Pager page={page} total={list.data.total} pageSize={PAGE_SIZE} onPage={setPage} />
    </>
  );
}

function Collections({ userId }: { userId: string }) {
  const confirmation = useConfirmation();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const collections = useQuery({ queryKey: ["archive", "collections", userId], queryFn: () => fetchCollections(userId) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["archive"] });

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("collections").insert({ user_id: userId, name: name.trim() });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      setName("");
      toast.success("Koleksiyon oluşturuldu.");
      await refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const rename = useMutation({
    mutationFn: async (r: { id: string; name: string }) => {
      const { error } = await supabase.from("collections").update({ name: r.name.trim() }).eq("id", r.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      setRenaming(null);
      await refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("collections").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      setOpenId(null);
      toast.success("Koleksiyon silindi.");
      await refresh();
    },
    onError: (e) => toast.error(e.message),
  });

  const onCreate = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) create.mutate();
  };
  const open = collections.data?.find((c) => c.id === openId) ?? null;

  return (
    <div>
      {confirmation.dialog}
      <form onSubmit={onCreate} className="grid max-w-md grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Yeni koleksiyon adı" aria-label="Yeni koleksiyon adı" maxLength={60} />
        <Button type="submit" disabled={!name.trim() || create.isPending}>
          Oluştur
        </Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">Koleksiyonlarını yalnızca sen görürsün.</p>

      <div className="mt-5">
        {collections.isPending ? (
          <LoadingState />
        ) : collections.isError ? (
          <ErrorState message={collections.error.message} onRetry={() => void collections.refetch()} />
        ) : collections.data.length === 0 ? (
          <EmptyState icon={FolderOpen} title="Henüz koleksiyonun yok" text="Soruları konularına ya da çalışma planına göre gruplamak için bir koleksiyon oluştur." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {collections.data.map((c) => (
              <li key={c.id} className={`rounded-2xl border bg-card p-3 ${c.id === openId ? "border-primary" : "border-border"}`}>
                {renaming?.id === c.id ? (
                  <form
                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (renaming.name.trim()) rename.mutate(renaming);
                    }}
                  >
                    <Input value={renaming.name} onChange={(e) => setRenaming({ id: c.id, name: e.target.value })} aria-label="Koleksiyon adı" maxLength={60} autoFocus />
                    <Button type="submit" size="sm" disabled={rename.isPending}>
                      Kaydet
                    </Button>
                  </form>
                ) : (
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                    <button type="button" className="min-w-0 text-left" onClick={() => setOpenId(c.id === openId ? null : c.id)}>
                      <span className="block truncate font-semibold">{c.name}</span>
                      <span className="block text-xs text-muted-foreground">{c.questionIds.length} soru</span>
                    </button>
                    <span className="flex">
                      <Button variant="ghost" size="icon" className="size-8" aria-label={`${c.name} adını değiştir`} onClick={() => setRenaming({ id: c.id, name: c.name })}>
                        <Pencil className="size-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="size-8" aria-label={`${c.name} koleksiyonunu sil`} disabled={remove.isPending} onClick={() => confirmation.ask({ title: "Koleksiyon silinsin mi?", description: `“${c.name}” koleksiyonu ve içindeki ${c.questionIds.length} soru bağlantısı kaldırılacak. Soruların kendisi silinmez.`, danger: true, confirmLabel: "Evet, sil", onConfirm: () => remove.mutateAsync(c.id) })}>
                        <Trash2 className="size-4" />
                      </Button>
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {open ? (
        <section className="mt-6">
          <h2 className="mb-3 text-lg font-bold">{open.name}</h2>
          <QuestionList key={open.id} tab="koleksiyonlar" userId={userId} collection={open} />
        </section>
      ) : null}
    </div>
  );
}

function ArchivePage() {
  const { sekme } = Route.useSearch();
  const { user } = useAuth();
  const tab: TabKey = sekme ?? "kaydedilenler";
  if (!user) return <LoadingState />;

  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Arşivim</h1>
      <p className="mt-1 text-sm text-muted-foreground">Kaydettiklerin, paylaşımların, taslakların ve özel koleksiyonların.</p>

      <section className="mt-4 rounded-2xl border border-border bg-card p-4">
        <h2 className="font-semibold">Yedekle ve indir</h2>
        <p className="mt-1 text-sm text-muted-foreground">Kendi sorularını, çözümlerini ve listelerini cihazına indir. Yalnızca sana ait veriler dışa aktarılır.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <ExportButton label="Arşivimi ZIP olarak hazırla" icon={<FolderArchive className="size-4" />} build={() => buildArchiveZip(user.id)} />
          <ExportButton label="Verilerimi JSON olarak hazırla" icon={<FileJson className="size-4" />} build={() => buildArchiveJson(user.id)} />
        </div>
        <ArchiveRestore userId={user.id} />
      </section>

      <nav aria-label="Arşiv bölümleri" className="mt-5 flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((t) => (
          <Link
            key={t.key}
            to="/arsiv"
            search={t.key === "kaydedilenler" ? {} : { sekme: t.key }}
            aria-current={t.key === tab ? "page" : undefined}
            className={`shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium ${t.key === tab ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <div className="mt-5">{tab === "koleksiyonlar" ? <Collections userId={user.id} /> : <QuestionList key={tab} tab={tab} userId={user.id} collection={null} />}</div>
    </div>
  );
}
