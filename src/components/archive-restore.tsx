import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { parseArchive, archiveIds, type RestoreArchive } from "@/lib/archive-schema";
import { restoreArchive } from "@/lib/restore";
import { useConfirmation } from "./confirmation";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

export function ArchiveRestore({ userId }: { userId: string }) {
  const [archive, setArchive] = useState<RestoreArchive | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const qc = useQueryClient();
  const confirmation = useConfirmation();
  const restore = useMutation({
    mutationFn: (value: RestoreArchive) => restoreArchive(value, userId),
    onSuccess: async (r) => {
      const message = `${r.available} erişilebilir soru için listeler ve ${r.collections} koleksiyon geri yüklendi. ${r.skipped} bulunamayan veya erişilemeyen soru atlandı.`;
      setResult(message);
      setArchive(null);
      toast.success("Geri yükleme tamamlandı.");
      await Promise.all(["archive", "reactions", "questions", "question"].map((key) => qc.invalidateQueries({ queryKey: [key] })));
    },
    onError: (e) => setError(e.message),
  });
  return (
    <div className="mt-4 border-t border-border pt-4">
      {confirmation.dialog}
      <h3 className="font-semibold">JSON yedeğini geri yükle</h3>
      <p className="mt-1 text-sm text-muted-foreground">Beğeniler, kayıtlar ve koleksiyonlar mevcut listelerine eklenir. Aynı adlı koleksiyonlar birleştirilir. Erişilemeyen sorular atlanır; sorular, görseller ve profil geri yüklenmez.</p>
      <Label htmlFor="archive-json" className="mt-3 block">SoruKampüs JSON yedeği</Label>
      <Input id="archive-json" type="file" accept=".json,application/json" disabled={restore.isPending} className="mt-2 max-w-md" onChange={async (e) => {
        const file = e.target.files?.[0];
        setArchive(null); setError(""); setResult("");
        if (!file) return;
        try {
          if (file.size > 5 * 1024 * 1024) throw new Error("JSON yedeği en fazla 5 MB olabilir.");
          setArchive(parseArchive(await file.text()));
        } catch (err) { setError(err instanceof Error ? err.message : "Dosya okunamadı."); }
      }} />
      {archive ? <p className="mt-2 text-sm">{archiveIds(archive).length} soru bağlantısı ve {archive.collections.length} koleksiyon. Mevcut veriler silinmez.</p> : null}
      <Button className="mt-3" size="sm" disabled={!archive || restore.isPending} onClick={() => { if (archive) { const value = archive; setError(""); confirmation.ask({ title: "Arşiv listeleri geri yüklensin mi?", description: `${archiveIds(value).length} soru bağlantısı ve ${value.collections.length} koleksiyon mevcut listelerine eklenecek. Mevcut veriler silinmez; erişilemeyen sorular atlanır.`, confirmLabel: "Evet, geri yükle", onConfirm: () => restore.mutateAsync(value) }); } }}>
        {restore.isPending ? "Geri yükleniyor…" : "Listeleri geri yükle"}
      </Button>
      {error ? <p role="alert" className="mt-2 text-sm text-destructive">{error}</p> : null}
      {result ? <p role="status" className="mt-2 text-sm">{result}</p> : null}
    </div>
  );
}