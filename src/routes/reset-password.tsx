import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Yeni şifre belirle – Rotanet" },
      { name: "description", content: "Rotanet hesabın için yeni bir şifre belirle." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Yeni şifre belirle – Rotanet" },
      { property: "og:description", content: "Rotanet hesabın için yeni bir şifre belirle." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [recovery, setRecovery] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setRecovery(true);
  }, []);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("Şifre en az 8 karakter olmalı.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error("Şifre güncellenemedi: " + error.message);
      return;
    }
    toast.success("Şifren güncellendi.");
    await navigate({ to: "/" });
  };

  if (loading) return null;

  if (!user) {
    return (
      <div className="mx-auto max-w-sm rounded-2xl border border-border bg-card p-6 text-center shadow-card">
        <p className="font-semibold">{recovery ? "Bağlantı doğrulanıyor…" : "Bu bağlantı geçersiz ya da süresi dolmuş."}</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/auth">Yeni bağlantı iste</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-sm rounded-2xl border border-border bg-card p-6 shadow-card">
      <h1 className="text-xl font-bold">Yeni şifre belirle</h1>
      <form onSubmit={(e) => void onSubmit(e)} className="mt-4 space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="new-password">Yeni şifre</Label>
          <Input id="new-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required />
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          Şifreyi kaydet
        </Button>
      </form>
    </div>
  );
}
