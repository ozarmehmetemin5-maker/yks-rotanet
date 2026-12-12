import { useState, type ReactNode } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { deliverFile, type ExportFile } from "@/lib/export";
import { useConfirmation } from "./confirmation";
import { Button } from "@/components/ui/button";

// Two taps on purpose: phones only allow a download or share sheet straight from a tap,
// so the file is prepared first and handed over by a second, immediate tap.
export function ExportButton({ label, build, icon, variant = "outline", size = "sm", disabled, confirmation }: { label: string; build: () => Promise<ExportFile>; icon?: ReactNode; variant?: "outline" | "default" | "ghost"; size?: "sm" | "default"; disabled?: boolean; confirmation?: { title: string; description: string } }) {
  const confirm = useConfirmation();
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState<ExportFile | null>(null);

  if (ready) {
    return (
      <Button
        type="button"
        size={size}
        onClick={() => {
          void deliverFile(ready);
          setReady(null);
        }}
      >
        <Download className="size-4" /> İndir: {ready.filename}
      </Button>
    );
  }
  const prepare = async () => {
    setBusy(true);
    try { setReady(await build()); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Dosya hazırlanamadı."); }
    finally { setBusy(false); }
  };
  return (
    <>
    {confirm.dialog}
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={busy || disabled === true}
      onClick={() => { if (confirmation) confirm.ask({ ...confirmation, confirmLabel: "Evet, hazırla", onConfirm: prepare }); else void prepare(); }}
    >
      {busy ? <Loader2 className="size-4 animate-spin" /> : icon}
      {busy ? "Hazırlanıyor…" : label}
    </Button>
    </>
  );
}
