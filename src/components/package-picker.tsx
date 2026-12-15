import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, GraduationCap, Layers, PencilLine, Sparkles, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PACKAGES, type PackageKey } from "@/lib/constants";
import { Logo } from "./common";

const LOOKS: Record<PackageKey, { icon: LucideIcon; card: string; chip: string; button: string }> = {
  soru: { icon: PencilLine, card: "border-border bg-card", chip: "bg-primary/10 text-primary", button: "bg-primary text-primary-foreground" },
  soru_koc: { icon: Layers, card: "border-transparent bg-brand text-primary-foreground shadow-glow lg:-translate-y-2", chip: "bg-primary-foreground/20 text-primary-foreground", button: "bg-primary-foreground text-primary" },
  koc: { icon: GraduationCap, card: "border-violet/40 bg-accent", chip: "bg-violet/15 text-violet", button: "bg-violet text-primary-foreground" },
};

export function useSavePackage(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (key: PackageKey) => {
      const { error } = await supabase.from("profiles").update({ package: key }).eq("id", userId);
      if (error) throw new Error(error.message);
      return key;
    },
    onSuccess: async (key) => {
      await qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success(`${PACKAGES.find((p) => p.key === key)?.name ?? "Paket"} paketin hazır.`);
    },
    onError: (e) => toast.error("Paket kaydedilemedi: " + e.message),
  });
}

/** Three free packages; picking one saves it on the profile. */
export function PackagePicker({ userId, current }: { userId: string; current: string | null }) {
  const save = useSavePackage(userId);
  return (
    <ul className="grid gap-4 lg:grid-cols-3 lg:items-stretch">
      {PACKAGES.map((p) => {
        const look = LOOKS[p.key];
        const selected = current === p.key;
        const Icon = look.icon;
        return (
          <li key={p.key} className={`animate-fade-up relative flex min-w-0 flex-col rounded-3xl border p-5 shadow-card transition-transform sm:p-6 ${look.card} ${selected ? "ring-3 ring-ring" : ""}`}>
            {p.popular ? <span className="absolute -top-3 left-5 inline-flex items-center gap-1 rounded-full bg-gold px-3 py-1 text-xs font-bold text-navy shadow-card"><Sparkles className="size-3.5" /> En Çok Tercih Edilen</span> : null}
            <span className={`flex size-12 items-center justify-center rounded-2xl ${look.chip}`}><Icon className="size-6" /></span>
            <h3 className="mt-4 text-lg font-extrabold tracking-tight">{p.name}</h3>
            <p className="text-sm opacity-80">{p.tagline}</p>
            <p className="mt-4 flex items-baseline gap-2"><span className="text-4xl font-extrabold tracking-tight">0 TL</span><span className="text-sm font-semibold opacity-80">Ücretsiz</span></p>
            <ul className="mt-4 flex-1 space-y-2 text-sm">
              {p.features.map((f) => <li key={f} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2"><Check className="mt-0.5 size-4 shrink-0" /><span>{f}</span></li>)}
            </ul>
            <button type="button" disabled={save.isPending || selected} aria-pressed={selected} onClick={() => save.mutate(p.key)} className={`mt-5 h-11 w-full cursor-pointer rounded-xl text-sm font-bold transition-transform active:scale-[0.97] disabled:cursor-default disabled:opacity-70 ${look.button}`}>
              {selected ? "Seçili paketin" : save.isPending && save.variables === p.key ? "Kaydediliyor…" : `${p.name} paketini seç`}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Shown over the app until a signed-in student has picked a package. */
export function PackageWelcome({ userId }: { userId: string }) {
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="welcome-title" className="fixed inset-0 z-[60] overflow-y-auto bg-background">
      <div className="bg-hero px-5 pb-24 pt-10 text-center text-hero-foreground sm:pt-14">
        <Logo variant="horizontal" dark className="mx-auto w-full max-w-xs sm:max-w-sm" />
        <h1 id="welcome-title" className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">Rotanet’e Hoş Geldin!</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-hero-foreground/85 sm:text-base">YKS yolculuğunda sana en uygun çalışma modelini seç.</p>
      </div>
      <div className="mx-auto -mt-14 w-full max-w-5xl px-4 pb-12">
        <PackagePicker userId={userId} current={null} />
        <p className="mt-5 text-center text-xs text-muted-foreground">Bütün paketler ücretsizdir. Paketini daha sonra profil ayarlarından değiştirebilirsin.</p>
      </div>
    </div>
  );
}
