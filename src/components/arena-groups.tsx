import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchArenaGroups, type ArenaGroup } from "@/lib/data";
import { formatMinutes, GROUP_LIMIT, rankGroup } from "@/lib/study";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useConfirmation } from "./confirmation";
import { CARD } from "./study-panels";

/** Friend groups: a weekly ranking among people who share a code. Every read and write goes through database functions. */
export function ArenaGroups({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const confirmation = useConfirmation();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const groups = useQuery({ queryKey: ["arena", "groups", userId], queryFn: fetchArenaGroups, enabled: !!userId, refetchInterval: 60_000 });
  const refresh = () => qc.invalidateQueries({ queryKey: ["arena", "groups"] });
  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("create_arena_group", { _name: name.trim() });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: async (newCode) => { setName(""); toast.success(`Grup kuruldu. Davet kodu: ${newCode}`); await refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const join = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("join_arena_group", { _code: code.trim() });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => { setCode(""); toast.success("Gruba katıldın."); await refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const leave = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("leave_arena_group", { _group_id: id });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => { toast.success("Gruptan ayrıldın."); await refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const copy = async (g: ArenaGroup) => {
    try { await navigator.clipboard.writeText(g.code); toast.success("Davet kodu kopyalandı."); } catch { toast.message(`Davet kodu: ${g.code}`); }
  };
  const onCreate = (e: FormEvent) => { e.preventDefault(); if (name.trim().length >= 2) create.mutate(); };
  const onJoin = (e: FormEvent) => { e.preventDefault(); if (code.trim().length >= 4) join.mutate(); };

  return (
    <section aria-labelledby="arena-groups" className={CARD}>
      {confirmation.dialog}
      <h2 id="arena-groups" className="flex items-center gap-2 text-base font-bold tracking-tight"><Users className="size-4 text-primary" aria-hidden="true" /> Arkadaş grupların</h2>
      <p className="mt-1 text-sm text-muted-foreground">Arkadaşlarınla grup kur, kodu paylaş; haftalık çalışma süreniz kendi aranızda sıralansın. Sıralama her pazartesi sıfırdan başlar.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <form onSubmit={onCreate} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Yeni grup adı" aria-label="Yeni grup adı" className="text-base" />
          <Button type="submit" disabled={create.isPending || name.trim().length < 2}>Grup kur</Button>
        </form>
        <form onSubmit={onJoin} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 8))} placeholder="Davet kodu" aria-label="Davet kodu" className="text-base uppercase" />
          <Button type="submit" variant="secondary" disabled={join.isPending || code.trim().length < 4}>Katıl</Button>
        </form>
      </div>
      {groups.isPending ? (
        <div role="status" className="skeleton mt-4 h-24 rounded-xl"><span className="sr-only">Gruplar yükleniyor…</span></div>
      ) : groups.isError ? (
        <p className="mt-4 text-sm text-destructive">{groups.error.message}</p>
      ) : groups.data.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Henüz bir grubun yok. İlk grubunu kur, kodu arkadaşlarına gönder.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {groups.data.map((g) => (
            <li key={g.id} className="rounded-xl border border-border p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <p className="min-w-0"><strong className="block truncate text-sm">{g.name}</strong><span className="block text-xs text-muted-foreground">{g.members.length}/{GROUP_LIMIT} kişi · Kod: <span className="font-semibold tracking-widest text-foreground">{g.code}</span></span></p>
                <span className="flex gap-1">
                  <Button type="button" size="icon" variant="ghost" aria-label={`${g.name} davet kodunu kopyala`} onClick={() => void copy(g)}><Copy className="size-4" /></Button>
                  <Button type="button" size="sm" variant="ghost" disabled={leave.isPending} onClick={() => confirmation.ask({ title: "Gruptan ayrılmak istiyor musun?", description: g.members.length === 1 ? "Gruptaki son kişisin; ayrılınca grup silinir." : "Grup sıralamasında görünmezsin. Kodla yeniden katılabilirsin.", confirmLabel: "Evet, ayrıl", onConfirm: () => leave.mutateAsync(g.id) })}>Ayrıl</Button>
                </span>
              </div>
              <ol className="mt-2 space-y-1">
                {rankGroup(g.members).map((m) => (
                  <li key={m.user_id} aria-current={m.user_id === userId ? "true" : undefined} className={`grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${m.user_id === userId ? "bg-accent font-semibold" : ""}`}>
                    <span className="text-center text-xs font-bold text-muted-foreground">{m.rank}</span>
                    <span className="truncate">{m.display_name}{m.user_id === userId ? " (Sen)" : ""}</span>
                    <span className="whitespace-nowrap text-xs text-muted-foreground">Bu hafta <strong className="text-foreground">{formatMinutes(m.week_minutes)}</strong></span>
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
