import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { MailCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { useAuth } from "@/hooks/use-auth";
import { saveRememberChoice } from "@/lib/remember";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/common";

export const Route = createFileRoute("/auth")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Giriş yap veya kayıt ol – Rotanet" },
      { name: "description", content: "Rotanet hesabına giriş yap ya da ücretsiz kayıt ol; TYT ve AYT sorularını paylaşmaya başla." },
      { property: "og:title", content: "Giriş yap veya kayıt ol – Rotanet" },
      { property: "og:description", content: "Rotanet hesabına giriş yap ya da ücretsiz kayıt ol." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Mode = "giris" | "kayit" | "sifre";

function GoogleButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-sm font-medium text-[#1F1F1F] disabled:opacity-60 dark:border-[#8E918F] dark:bg-[#131314] dark:text-[#E3E3E3]"
    >
      <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18">
        <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
        <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
      </svg>
      Google ile devam et
    </button>
  );
}

function AuthPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("giris");
  const [accepted, setAccepted] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<null | "dogrulama" | "sifre">(null);

  const onGoogle = async () => {
    setBusy(true);
    saveRememberChoice(remember);
    const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if ("error" in result && result.error) {
      setBusy(false);
      toast.error("Google ile giriş yapılamadı. Lütfen tekrar dene.");
      return;
    }
    if ("redirected" in result && result.redirected) return;
    setBusy(false);
    await navigate({ to: "/" });
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "giris") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) {
          toast.error(error.message.includes("confirmed") ? "Önce e-postandaki doğrulama bağlantısına tıklamalısın." : "E-posta veya şifre hatalı.");
          return;
        }
        saveRememberChoice(remember);
        await navigate({ to: "/" });
      } else if (mode === "kayit") {
        const uname = username.trim().toLowerCase();
        if (!/^[a-z0-9_.]{3,24}$/.test(uname)) {
          toast.error("Kullanıcı adı 3-24 karakter olmalı; küçük harf, rakam, nokta ve alt çizgi kullanılabilir.");
          return;
        }
        if (!accepted) {
          toast.error("Kayıt olmak için Topluluk Kuralları’nı ve Gizlilik/KVKK metnini kabul etmelisin.");
          return;
        }
        if (password.length < 8) {
          toast.error("Şifre en az 8 karakter olmalı.");
          return;
        }
        const { data: taken } = await supabase.from("profiles").select("id").eq("username", uname).maybeSingle();
        if (taken) {
          toast.error("Bu kullanıcı adı alınmış.");
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin, data: { username: uname } },
        });
        if (error) {
          toast.error(error.message.includes("registered") ? "Bu e-posta ile zaten bir hesap var." : "Kayıt tamamlanamadı: " + error.message);
          return;
        }
        if (data.session) await navigate({ to: "/" });
        else setSent("dogrulama");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
        if (error) {
          toast.error("Bağlantı gönderilemedi: " + error.message);
          return;
        }
        setSent("sifre");
      }
    } finally {
      setBusy(false);
    }
  };

  if (!loading && user) {
    return (
      <div className="mx-auto max-w-sm rounded-2xl border border-border bg-card p-6 text-center shadow-card">
        <p className="font-semibold">Zaten giriş yaptın.</p>
        <Button asChild className="mt-4">
          <Link to="/">Ana sayfaya git</Link>
        </Button>
      </div>
    );
  }

  if (sent) {
    return (
      <div className="mx-auto max-w-sm rounded-2xl border border-border bg-card p-6 text-center shadow-card">
        <MailCheck className="mx-auto size-10 text-sky" />
        <h1 className="mt-3 text-lg font-bold">E-postanı kontrol et</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {sent === "dogrulama"
            ? `${email} adresine bir doğrulama bağlantısı gönderdik. Bağlantıya tıkladıktan sonra giriş yapabilirsin.`
            : `${email} adresine şifre yenileme bağlantısı gönderdik.`}
        </p>
        <Button
          variant="outline"
          className="mt-5"
          onClick={() => {
            setSent(null);
            setMode("giris");
          }}
        >
          Giriş ekranına dön
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-sm">
      <div className="mb-6 flex flex-col items-center text-center">
        <Logo variant="horizontal" className="w-60" />
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight">{mode === "giris" ? "Tekrar hoş geldin" : mode === "kayit" ? "Rotanet'e katıl" : "Şifreni yenile"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "sifre" ? "E-postanı yaz, sana yenileme bağlantısı gönderelim." : "Çöz, paylaş, öğren, geliş."}
        </p>
      </div>
      <div className="rounded-2xl border border-border bg-card p-5 shadow-card">
        {mode !== "sifre" ? (
          <>
            <div className="mb-4 grid grid-cols-2 rounded-lg bg-muted p-1 text-sm font-medium">
              <button type="button" onClick={() => setMode("giris")} className={`rounded-md py-1.5 ${mode === "giris" ? "bg-background shadow-xs" : "text-muted-foreground"}`}>
                Giriş yap
              </button>
              <button type="button" onClick={() => setMode("kayit")} className={`rounded-md py-1.5 ${mode === "kayit" ? "bg-background shadow-xs" : "text-muted-foreground"}`}>
                Kayıt ol
              </button>
            </div>
            <GoogleButton onClick={() => void onGoogle()} disabled={busy} />
            {mode === "kayit" ? <p className="mt-2 text-center text-xs text-muted-foreground">Google ile devam ederek <Link to="/kurallar" target="_blank" className="underline">Topluluk Kuralları</Link>’nı ve <Link to="/gizlilik" target="_blank" className="underline">Gizlilik/KVKK</Link> metnini kabul etmiş olursun.</p> : null}
            <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" /> veya <span className="h-px flex-1 bg-border" />
            </div>
          </>
        ) : null}
        <form onSubmit={(e) => void onSubmit(e)} className="space-y-3">
          {mode === "kayit" ? (
            <div className="space-y-1.5">
              <Label htmlFor="username">Kullanıcı adı</Label>
              <Input id="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="ornek_kullanici" autoComplete="username" required />
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="email">E-posta</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </div>
          {mode !== "sifre" ? (
            <div className="space-y-1.5">
              <Label htmlFor="password">Şifre</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "giris" ? "current-password" : "new-password"}
                required
              />
            </div>
          ) : null}
          {mode === "giris" ? (
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4 rounded border-input accent-primary" />
              <span>Beni Hatırla</span>
              <span className="text-xs text-muted-foreground">(işaretlemezsen tarayıcı kapanınca çıkış yapılır)</span>
            </label>
          ) : null}
          {mode === "kayit" ? (
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} required className="mt-0.5 size-4 shrink-0 rounded border-input accent-primary" />
              <span>
                <Link to="/kurallar" target="_blank" className="font-medium text-primary underline">Topluluk Kuralları</Link>’nı ve{" "}
                <Link to="/gizlilik" target="_blank" className="font-medium text-primary underline">Gizlilik/KVKK</Link> metnini okudum, kabul ediyorum.
              </span>
            </label>
          ) : null}
          <Button type="submit" className="w-full" disabled={busy}>
            {mode === "giris" ? "Giriş yap" : mode === "kayit" ? "Kayıt ol" : "Bağlantı gönder"}
          </Button>
        </form>
        <div className="mt-4 text-center text-sm">
          {mode === "sifre" ? (
            <button type="button" className="text-primary hover:underline" onClick={() => setMode("giris")}>
              Giriş ekranına dön
            </button>
          ) : (
            <button type="button" className="text-primary hover:underline" onClick={() => setMode("sifre")}>
              Şifremi unuttum
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
