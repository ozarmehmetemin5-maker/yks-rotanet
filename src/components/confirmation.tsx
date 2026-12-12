import { useRef, useState } from "react";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";

type Confirmation = {
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => unknown | Promise<unknown>;
};

/** Store a snapshot of the requested action; never execute it on the initial click. */
export function useConfirmation() {
  const [request, setRequest] = useState<Confirmation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  const cancel = () => { if (!running.current) { setRequest(null); setError(""); } };
  return {
    ask: (value: Confirmation) => { if (!running.current) { setError(""); setRequest(value); } },
    dialog: (
      <Dialog open={!!request} onOpenChange={(open) => { if (!open) cancel(); }}>
        <DialogContent onEscapeKeyDown={(e) => { if (busy) e.preventDefault(); }} onPointerDownOutside={(e) => { if (busy) e.preventDefault(); }}>
          <DialogHeader>
            <DialogTitle>{request?.title ?? "İşlemi onayla"}</DialogTitle>
            <DialogDescription>{request?.description ?? "Devam etmek istiyor musun?"}</DialogDescription>
          </DialogHeader>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} autoFocus onClick={cancel}>Vazgeç</Button>
            <Button type="button" variant={request?.danger ? "destructive" : "default"} disabled={busy} onClick={async () => {
              if (!request || running.current) return;
              running.current = true; setBusy(true);
              try { await request.onConfirm(); setRequest(null); }
              catch (e) { setError(e instanceof Error ? e.message : "İşlem tamamlanamadı."); }
              finally { running.current = false; setBusy(false); }
            }}>{busy ? "İşleniyor…" : (request?.confirmLabel ?? "Evet, onayla")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ),
  };
}