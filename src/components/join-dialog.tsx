import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { saveReturnTo } from "@/lib/acquisition";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const EVENT = "rotanet:join";

/** Opens the gentle "become a member" window for a visitor and remembers the page to come back to. */
export function askToJoin(action: string) {
  if (typeof window === "undefined") return;
  saveReturnTo(`${window.location.pathname}${window.location.search}${window.location.hash}`);
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: action }));
}

/** Mounted once in the app shell. */
export function JoinDialog() {
  const [action, setAction] = useState<string | null>(null);
  useEffect(() => {
    const onAsk = (e: Event) => setAction(e instanceof CustomEvent && typeof e.detail === "string" ? e.detail : "Devam etmek");
    window.addEventListener(EVENT, onAsk);
    return () => window.removeEventListener(EVENT, onAsk);
  }, []);
  return (
    <Dialog open={action !== null} onOpenChange={(open) => { if (!open) setAction(null); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Devam etmek için ücretsiz üye ol</DialogTitle>
          <DialogDescription>{action} için bir hesabın olmalı. Kayıt bir dakikadan kısa sürer; bitince kaldığın yere geri dönersin.</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button type="button" variant="ghost" onClick={() => setAction(null)}>Şimdi değil</Button>
          <Button asChild onClick={() => setAction(null)}><Link to="/auth">Ücretsiz üye ol</Link></Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
