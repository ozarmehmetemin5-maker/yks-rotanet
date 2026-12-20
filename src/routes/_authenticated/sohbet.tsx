import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CornerDownRight, Flag, MessagesSquare, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { fetchChat, fetchTopics, type ChatMessage, type ChatThread } from "@/lib/data";
import { CHAT_EXAMS, CHAT_SUBJECTS, chatSubjectLabel, isChatExam, isChatSubject, timeAgo, type ChatExam, type ChatSubject } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/charts";
import { EmptyState, ErrorState, LoadingState, UserAvatar } from "@/components/common";
import { useConfirmation } from "@/components/confirmation";
import { MathText } from "@/components/math-text";

type Search = { sinav?: ChatExam; ders?: ChatSubject };

export const Route = createFileRoute("/_authenticated/sohbet")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): Search => ({ ...(isChatExam(s["sinav"]) ? { sinav: s["sinav"] } : {}), ...(isChatSubject(s["ders"]) ? { ders: s["ders"] } : {}) }),
  head: () => ({
    meta: [
      { title: "Rotanet Sohbet – Takıldığın soruyu birlikte çözelim" },
      { name: "description", content: "TYT ve AYT derslerinde takıldığın soruyu yaz, diğer öğrencilerle tartış." },
      { property: "og:title", content: "Rotanet Sohbet" },
      { property: "og:description", content: "Takıldığın soruyu paylaş, birlikte çözelim." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ChatPage,
});

const selectClass = "h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-base sm:text-sm";
const CHIP = "rounded-full px-2 py-0.5 text-[11px] font-semibold";

/** New and removed messages arrive live; a burst of them causes one refresh. */
function useChatLive() {
  const qc = useQueryClient();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ring = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void qc.invalidateQueries({ queryKey: ["chat"] }), 300);
    };
    const channel = supabase
      .channel(`campus-chat-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "discussion_messages" }, ring)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "discussion_messages" }, ring)
      .subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [qc]);
}

function Bubble({ m, reply, canRemove, onReport, onRemove }: { m: ChatMessage; reply?: boolean; canRemove: boolean; onReport: () => void; onRemove: () => void }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
      <UserAvatar src={null} name={m.author_name} className={reply ? "size-8 text-xs" : "size-10 text-sm"} />
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="truncate font-bold">{m.author_name}</span>
          {reply ? null : (
            <>
              <span className={`${CHIP} bg-primary/10 text-primary`}>{m.exam_type}</span>
              <span className={`${CHIP} bg-violet/10 text-violet`}>{chatSubjectLabel(m.subject)}</span>
              {m.topic ? <span className={`${CHIP} bg-secondary text-secondary-foreground`}>{m.topic}</span> : null}
            </>
          )}
          <time dateTime={m.created_at} className="text-xs text-muted-foreground">{timeAgo(m.created_at)}</time>
        </p>
        <div className={`mt-1.5 break-words rounded-2xl rounded-tl-md px-3.5 py-2.5 text-sm leading-relaxed ${reply ? "bg-muted" : "bg-secondary/70"}`}><MathText text={m.content} /></div>
        <div className="mt-1 flex gap-1">
          <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground" onClick={onReport}><Flag className="size-3.5" /> Bildir</Button>
          {canRemove ? <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground" onClick={onRemove}><Trash2 className="size-3.5" /> Kaldır</Button> : null}
        </div>
      </div>
    </div>
  );
}

function ChatPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const confirmation = useConfirmation();
  useChatLive();

  const [exam, setExam] = useState<ChatExam>(search.sinav ?? "TYT");
  const [subject, setSubject] = useState<ChatSubject>(search.ders ?? "matematik");
  const [topic, setTopic] = useState("");
  const [content, setContent] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [report, setReport] = useState<ChatMessage | null>(null);
  const [reason, setReason] = useState("");

  const chat = useQuery({ queryKey: ["chat", search.sinav ?? null, search.ders ?? null], queryFn: () => fetchChat({ ...(search.sinav ? { exam: search.sinav } : {}), ...(search.ders ? { subject: search.ders } : {}) }), enabled: !!user });
  const topics = useQuery({ queryKey: ["topics"], queryFn: fetchTopics });
  const topicNames = (topics.data ?? []).filter((t) => t.exam_type === exam && t.subject === subject).map((t) => t.name);

  const refresh = () => qc.invalidateQueries({ queryKey: ["chat"] });
  const send = useMutation({
    mutationFn: async (row: { content: string; parent_id?: string }) => {
      const { error } = await supabase.from("discussion_messages").insert({ exam_type: exam, subject, topic: topic.trim().slice(0, 80), ...row });
      if (error) throw new Error(error.code === "42501" ? "Mesaj gönderme yetkin yok." : error.message);
    },
    onSuccess: async (_d, row) => {
      if (row.parent_id) { setReplyTo(null); setReplyText(""); } else setContent("");
      toast.success(row.parent_id ? "Cevabın gönderildi." : "Mesajın paylaşıldı.");
      await refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("discussion_messages").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => { toast.success("Mesaj kaldırıldı."); await refresh(); },
  });
  const sendReport = useMutation({
    mutationFn: async (m: ChatMessage) => {
      const { error } = await supabase.from("reports").insert({ reporter_id: user?.id ?? "", message_id: m.id, reason: reason.trim() });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => { setReport(null); setReason(""); toast.success("Bildirimin yöneticiye iletildi."); },
    onError: (e) => toast.error(e.message),
  });

  const onSend = (e: FormEvent) => {
    e.preventDefault();
    if (content.trim()) send.mutate({ content: content.trim() });
  };
  const askRemove = (m: ChatMessage) => confirmation.ask({ title: "Mesaj kaldırılsın mı?", description: `“${m.content.slice(0, 80)}” ${m.parent_id ? "cevabı" : "mesajı ve cevapları"} kalıcı olarak kaldırılacak.`, danger: true, confirmLabel: "Evet, kaldır", onConfirm: () => remove.mutateAsync(m.id) });
  const canRemove = (m: ChatMessage) => isAdmin || m.user_id === user?.id;
  const setFilter = (next: Search) => void navigate({ to: ".", search: next, resetScroll: false });

  const thread = (t: ChatThread) => (
    <li key={t.id} className="animate-fade-up rounded-3xl border border-border bg-card p-4 shadow-card sm:p-5">
      <Bubble m={t} canRemove={canRemove(t)} onReport={() => setReport(t)} onRemove={() => askRemove(t)} />
      {t.replies.length ? (
        <ul className="mt-3 space-y-3 border-l-2 border-border pl-3 sm:ml-6 sm:pl-4">
          {t.replies.map((r) => <li key={r.id}><Bubble m={r} reply canRemove={canRemove(r)} onReport={() => setReport(r)} onRemove={() => askRemove(r)} /></li>)}
        </ul>
      ) : null}
      {replyTo === t.id ? (
        <form className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 sm:ml-6" onSubmit={(e) => { e.preventDefault(); if (replyText.trim()) send.mutate({ content: replyText.trim(), parent_id: t.id }); }}>
          <Textarea autoFocus value={replyText} onChange={(e) => setReplyText(e.target.value)} maxLength={2000} rows={2} placeholder="Cevabını yaz…" aria-label="Cevap" className="text-base" />
          <Button type="submit" size="icon" aria-label="Cevabı gönder" disabled={send.isPending || !replyText.trim()}><Send className="size-4" /></Button>
        </form>
      ) : (
        <Button type="button" variant="ghost" size="sm" className="mt-2 text-primary sm:ml-6" onClick={() => { setReplyTo(t.id); setReplyText(""); }}><CornerDownRight className="size-4" /> Cevap yaz{t.replies.length ? ` (${t.replies.length})` : ""}</Button>
      )}
    </li>
  );

  return (
    <div className="space-y-5">
      {confirmation.dialog}
      <PageHeader icon={MessagesSquare} title="Rotanet Sohbet" subtitle="Takıldığın soruyu paylaş, birlikte çözelim." />

      <form onSubmit={onSend} className="rounded-3xl border border-border bg-card p-4 shadow-card sm:p-5">
        <h2 className="text-base font-bold tracking-tight">Yeni mesaj</h2>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-[7rem_minmax(0,1fr)_minmax(0,1fr)]">
          <select value={exam} onChange={(e) => { if (isChatExam(e.target.value)) setExam(e.target.value); }} aria-label="Sınav türü" className={selectClass}>
            {CHAT_EXAMS.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <select value={subject} onChange={(e) => { if (isChatSubject(e.target.value)) { setSubject(e.target.value); setTopic(""); } }} aria-label="Ders" className={selectClass}>
            {CHAT_SUBJECTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          <div className="col-span-2 sm:col-span-1">
            <Input value={topic} onChange={(e) => setTopic(e.target.value)} list="chat-topics" maxLength={80} placeholder="Konu (seç ya da yaz)" aria-label="Konu" className="text-base sm:text-sm" />
            <datalist id="chat-topics">{topicNames.map((n) => <option key={n} value={n} />)}</datalist>
          </div>
        </div>
        <Textarea value={content} onChange={(e) => setContent(e.target.value)} maxLength={2000} rows={3} placeholder="Sorunu ya da düşünceni yaz…" aria-label="Mesaj" className="mt-2 text-base" />
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <p className="text-xs text-muted-foreground">Mesajında adın görünür. Yeni mesajlar sayfayı yenilemeden gelir.</p>
          <Button type="submit" disabled={send.isPending || !content.trim()}><Send className="size-4" /> Gönder</Button>
        </div>
      </form>

      <div className="grid grid-cols-2 gap-2 sm:max-w-md">
        <select value={search.sinav ?? ""} onChange={(e) => setFilter({ ...(isChatExam(e.target.value) ? { sinav: e.target.value } : {}), ...(search.ders ? { ders: search.ders } : {}) })} aria-label="Sınav filtresi" className={selectClass}>
          <option value="">TYT ve AYT</option>
          {CHAT_EXAMS.map((x) => <option key={x} value={x}>Yalnızca {x}</option>)}
        </select>
        <select value={search.ders ?? ""} onChange={(e) => setFilter({ ...(search.sinav ? { sinav: search.sinav } : {}), ...(isChatSubject(e.target.value) ? { ders: e.target.value } : {}) })} aria-label="Ders filtresi" className={selectClass}>
          <option value="">Tüm dersler</option>
          {CHAT_SUBJECTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      </div>

      {chat.isPending ? (
        <LoadingState />
      ) : chat.isError ? (
        <ErrorState message={chat.error.message} onRetry={() => void chat.refetch()} />
      ) : chat.data.length === 0 ? (
        <EmptyState icon={MessagesSquare} title="Burada henüz mesaj yok" text="İlk mesajı sen yaz; takıldığın soruyu birlikte çözelim." />
      ) : (
        <ul className="space-y-3">{chat.data.map(thread)}</ul>
      )}

      <Dialog open={!!report} onOpenChange={(open) => { if (!open && !sendReport.isPending) setReport(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mesajı bildir</DialogTitle>
            <DialogDescription>{report ? `${report.author_name}: “${report.content.slice(0, 120)}”` : ""}</DialogDescription>
          </DialogHeader>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} placeholder="Neden bildiriyorsun? (en az 3 karakter)" aria-label="Bildirme nedeni" className="text-base" />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={sendReport.isPending} onClick={() => setReport(null)}>Vazgeç</Button>
            <Button type="button" disabled={sendReport.isPending || reason.trim().length < 3} onClick={() => { if (report) sendReport.mutate(report); }}>{sendReport.isPending ? "Gönderiliyor…" : "Bildirimi gönder"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
