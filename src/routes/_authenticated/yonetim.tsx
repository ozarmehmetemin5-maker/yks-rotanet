import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Flag, ShieldAlert, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchProfiles, fetchSubtopics, fetchTopics, type Subtopic } from "@/lib/data";
import { EXAMS, SUBJECTS, subjectLabel, timeAgo, type Exam, type SubjectKey, isExam, isSubject } from "@/lib/constants";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useConfirmation } from "@/components/confirmation";
import { EmptyState, ErrorState, LoadingState, UserAvatar } from "@/components/common";

const TABS = [
  { key: "istatistik", label: "İstatistikler" },
  { key: "bildirilenler", label: "Bildirilenler" },
  { key: "kullanicilar", label: "Kullanıcılar" },
  { key: "koclar", label: "Koçlar" },
  { key: "konular", label: "Dersler ve konular" },
  { key: "kaynaklar", label: "Kayıt kaynakları" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export const Route = createFileRoute("/_authenticated/yonetim")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { sekme?: TabKey } => {
    const hit = TABS.find((t) => t.key === s["sekme"]);
    return hit && hit.key !== "istatistik" ? { sekme: hit.key } : {};
  },
  head: () => ({
    meta: [
      { title: "Yönetim paneli – Rotanet" },
      { name: "description", content: "Rotanet yönetim paneli." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Yönetim paneli – Rotanet" },
      { property: "og:description", content: "Rotanet yönetim paneli." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
});

const selectClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm";

const STAT_LABELS: Array<[string, string]> = [
  ["users", "Kullanıcı"],
  ["blocked", "Engellenen kullanıcı"],
  ["questions", "Yayındaki soru"],
  ["drafts", "Taslak"],
  ["solutions", "Çözüm"],
  ["comments", "Yorum"],
  ["likes", "Beğeni"],
  ["open_reports", "Açık bildirim"],
];

function Stats() {
  const stats = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_stats");
      if (error) throw new Error(error.message);
      return (data ?? {}) as Record<string, number>;
    },
  });
  if (stats.isPending) return <LoadingState />;
  if (stats.isError) return <ErrorState message={stats.error.message} onRetry={() => void stats.refetch()} />;
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {STAT_LABELS.map(([key, label]) => (
        <div key={key} className="rounded-2xl border border-border bg-card p-4">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="mt-1 text-2xl font-extrabold">{stats.data[key] ?? 0}</dd>
        </div>
      ))}
    </dl>
  );
}

type ReportRow = {
  id: string;
  reason: string;
  created_at: string;
  question_id: string | null;
  comment_id: string | null;
  reporter: { username: string } | null;
  question: { id: string; title: string } | null;
  comment: { id: string; content: string; question_id: string } | null;
  message_id: string | null;
  message: { id: string; content: string; author_name: string } | null;
};

function Reports() {
  const confirmation = useConfirmation();
  const qc = useQueryClient();
  const reports = useQuery({
    queryKey: ["admin", "reports"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reports")
        .select("id,reason,created_at,question_id,comment_id,message_id,reporter:profiles!reports_reporter_id_fkey(username),question:questions!reports_question_id_fkey(id,title),comment:comments!reports_comment_id_fkey(id,content,question_id),message:discussion_messages!reports_message_id_fkey(id,content,author_name)")
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw new Error(error.message);
      return data as unknown as ReportRow[];
    },
  });
  const act = useMutation({
    mutationFn: async ({ r, action }: { r: ReportRow; action: "kapat" | "sil" }) => {
      if (action === "sil") {
        const res = r.message_id ? await supabase.from("discussion_messages").delete().eq("id", r.message_id) : r.comment_id ? await supabase.from("comments").delete().eq("id", r.comment_id) : await supabase.from("questions").delete().eq("id", r.question_id ?? "");
        if (res.error) throw new Error(res.error.message);
        return;
      }
      const { error } = await supabase.from("reports").update({ status: "resolved" }).eq("id", r.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async (_d, v) => {
      toast.success(v.action === "sil" ? "İçerik kaldırıldı." : "Bildirim kapatıldı.");
      await Promise.all([qc.invalidateQueries({ queryKey: ["admin"] }), qc.invalidateQueries({ queryKey: ["questions"] }), qc.invalidateQueries({ queryKey: ["chat"] })]);
    },
    onError: (e) => toast.error(e.message),
  });

  if (reports.isPending) return <LoadingState />;
  if (reports.isError) return <ErrorState message={reports.error.message} onRetry={() => void reports.refetch()} />;
  if (reports.data.length === 0) return <EmptyState icon={Flag} title="Açık bildirim yok" text="Kullanıcılar bir içeriği bildirdiğinde burada görünür." />;
  return (
    <ul className="space-y-3">
      {confirmation.dialog}
      {reports.data.map((r) => {
        const qid = r.question?.id ?? r.comment?.question_id;
        return (
          <li key={r.id} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              @{r.reporter?.username ?? "kullanıcı"} · {timeAgo(r.created_at)} · {r.message_id ? "Sohbet mesajı" : r.comment_id ? "Yorum" : "Soru"}
            </p>
            <p className="mt-1 break-words text-sm font-medium">{r.message ? `${r.message.author_name}: “${r.message.content}”` : r.comment ? `“${r.comment.content}”` : (r.question?.title ?? "İçerik silinmiş")}</p>
            <p className="mt-1 break-words text-sm text-muted-foreground">Neden: {r.reason}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {qid ? (
                <Button asChild variant="outline" size="sm">
                  <Link to="/soru/$id" params={{ id: qid }}>
                    İçeriği aç
                  </Link>
                </Button>
              ) : null}
              <Button variant="destructive" size="sm" disabled={act.isPending} onClick={() => confirmation.ask({ title: "Bildirilen içerik silinsin mi?", description: `“${r.message?.content ?? r.comment?.content ?? r.question?.title ?? "İçerik"}” kalıcı olarak kaldırılacak. Bu işlem geri alınamaz.`, confirmLabel: "Evet, sil", danger: true, onConfirm: () => act.mutateAsync({ r, action: "sil" }) })}>
                <Trash2 className="size-4" /> {r.message_id ? "Mesajı kaldır" : r.comment_id ? "Yorumu kaldır" : "Soruyu sil"}
              </Button>
              <Button variant="ghost" size="sm" disabled={act.isPending} onClick={() => confirmation.ask({ title: "Bildirim kapatılsın mı?", description: `“${r.reason}” bildirimi çözüldü olarak işaretlenecek. İçerik silinmeyecek.`, onConfirm: () => act.mutateAsync({ r, action: "kapat" }) })}>
                Bildirimi kapat
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function UsersTab() {
  const confirmation = useConfirmation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [term, setTerm] = useState("");
  const [search, setSearch] = useState("");
  const users = useQuery({ queryKey: ["profiles", "admin", search], queryFn: () => fetchProfiles({ limit: 50, search }) });
  const block = useMutation({
    mutationFn: async ({ id, blocked }: { id: string; blocked: boolean }) => {
      const { error } = await supabase.rpc("admin_set_blocked", { _user_id: id, _blocked: blocked });
      if (error) throw new Error(error.message);
    },
    onSuccess: async (_d, v) => {
      toast.success(v.blocked ? "Kullanıcı engellendi." : "Engel kaldırıldı.");
      await Promise.all([qc.invalidateQueries({ queryKey: ["profiles"] }), qc.invalidateQueries({ queryKey: ["admin"] })]);
    },
    onError: (e) => toast.error(e.message),
  });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSearch(term.trim());
  };
  return (
    <div>
      {confirmation.dialog}
      <form onSubmit={onSubmit} className="grid max-w-md grid-cols-[minmax(0,1fr)_auto] gap-2">
        <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Kullanıcı adı ara" aria-label="Kullanıcı adı ara" />
        <Button type="submit">Ara</Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">Engellenen kullanıcılar soru, çözüm ve yorum paylaşamaz.</p>
      <div className="mt-4">
        {users.isPending ? (
          <LoadingState />
        ) : users.isError ? (
          <ErrorState message={users.error.message} onRetry={() => void users.refetch()} />
        ) : users.data.length === 0 ? (
          <EmptyState icon={Users} title="Kullanıcı bulunamadı" />
        ) : (
          <ul className="space-y-2">
            {users.data.map((p) => (
              <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-card p-3">
                <Link to="/u/$username" params={{ username: p.username }} className="flex min-w-0 items-center gap-3">
                  <UserAvatar src={p.avatarSrc} name={p.display_name || p.username} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">@{p.username}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {new Date(p.created_at).toLocaleDateString("tr-TR")} · {p.follower_count} takipçi{p.is_blocked ? " · Engelli" : ""}
                    </span>
                  </span>
                </Link>
                {p.id !== user?.id ? (
                  <Button size="sm" variant={p.is_blocked ? "outline" : "destructive"} disabled={block.isPending} onClick={() => confirmation.ask({ title: p.is_blocked ? "Kullanıcının engeli kaldırılsın mı?" : "Kullanıcı engellensin mi?", description: `@${p.username} ${p.is_blocked ? "yeniden soru, çözüm ve yorum paylaşabilecek." : "soru, çözüm ve yorum paylaşamayacak."}`, danger: !p.is_blocked, onConfirm: () => block.mutateAsync({ id: p.id, blocked: !p.is_blocked }) })}>
                    {p.is_blocked ? "Engeli kaldır" : "Engelle"}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** How many accounts came from each source and campaign (utm_source / utm_campaign); the database checks the administrator role. */
function Sources() {
  const rows = useQuery({
    queryKey: ["admin", "sources"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_signup_sources");
      if (error) throw new Error(error.message);
      return data;
    },
  });
  if (rows.isPending) return <LoadingState />;
  if (rows.isError) return <ErrorState message={rows.error.message} onRetry={() => void rows.refetch()} />;
  const total = rows.data.reduce((n, r) => n + Number(r.signups), 0);
  return (
    <div className="max-w-2xl">
      <p className="text-sm text-muted-foreground">Toplam <strong className="text-foreground">{total}</strong> kayıt. Kaynak, ziyaretçinin geldiği linkteki <code>utm_source</code> ve <code>utm_campaign</code> değerlerinden ya da /youtube ve /instagram sayfalarından alınır.</p>
      <div className="mt-3 overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[26rem] text-left text-sm">
          <thead className="bg-muted text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="px-3 py-2">Kaynak</th><th className="px-3 py-2">Kampanya</th><th className="px-3 py-2 text-right">Kayıt</th><th className="px-3 py-2 text-right">Son kayıt</th></tr></thead>
          <tbody>
            {rows.data.map((r) => (
              <tr key={`${r.source}|${r.campaign}`} className="border-t border-border">
                <td className="px-3 py-2 font-semibold">{r.source === "dogrudan" ? "Doğrudan / bilinmiyor" : r.source}</td>
                <td className="px-3 py-2 text-muted-foreground">{r.campaign || "–"}</td>
                <td className="px-3 py-2 text-right font-bold">{Number(r.signups)}</td>
                <td className="px-3 py-2 text-right text-muted-foreground">{r.last_signup ? timeAgo(r.last_signup) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Topics (konu) under one unit; only administrators can write them, the database checks the role. */
function SubtopicManager({ topicId, items }: { topicId: string; items: Subtopic[] }) {
  const confirmation = useConfirmation();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["topics"] });
  const fail = (e: Error) => toast.error(e.message.includes("duplicate") ? "Bu konu zaten var." : e.message);
  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("subtopics").insert({ topic_id: topicId, name: name.trim() });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => { setName(""); await refresh(); },
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("subtopics").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });
  return (
    <div className="mt-2 border-t border-border pt-2">
      {confirmation.dialog}
      <ul className="flex flex-wrap gap-1.5 empty:hidden">
        {items.map((x) => (
          <li key={x.id} className="inline-flex items-center gap-1 rounded-full bg-muted py-0.5 pl-2.5 pr-1 text-xs">
            {x.name}
            <button type="button" aria-label={`${x.name} konusunu sil`} disabled={remove.isPending} className="flex size-6 items-center justify-center rounded-full hover:bg-background" onClick={() => confirmation.ask({ title: "Konu silinsin mi?", description: `“${x.name}” kaldırılacak. Bu konuyla etiketli sorular silinmez, yalnızca ünitesiyle görünür.`, confirmLabel: "Evet, sil", danger: true, onConfirm: () => remove.mutateAsync(x.id) })}>×</button>
          </li>
        ))}
      </ul>
      <form className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim().length >= 2) add.mutate(); }}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Bu üniteye konu ekle (örn. Zincir kuralı)" aria-label="Yeni alt konu adı" maxLength={80} className="h-9" />
        <Button type="submit" size="sm" variant="secondary" disabled={name.trim().length < 2 || add.isPending}>Konu ekle</Button>
      </form>
    </div>
  );
}

function Topics() {
  const confirmation = useConfirmation();
  const qc = useQueryClient();
  const [exam, setExam] = useState<Exam>("TYT");
  const [subject, setSubject] = useState<SubjectKey>("matematik");
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const topics = useQuery({ queryKey: ["topics"], queryFn: fetchTopics });
  const subtopics = useQuery({ queryKey: ["topics", "sub"], queryFn: fetchSubtopics });
  const done = async (msg: string) => {
    toast.success(msg);
    await qc.invalidateQueries({ queryKey: ["topics"] });
  };
  const fail = (e: Error) => toast.error(e.message.includes("duplicate") ? "Bu konu zaten var." : e.message);
  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("topics").insert({ exam_type: exam, subject, name: name.trim() });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      setName("");
      await done("Konu eklendi.");
    },
    onError: fail,
  });
  const rename = useMutation({
    mutationFn: async (t: { id: string; name: string }) => {
      const { error } = await supabase.from("topics").update({ name: t.name.trim() }).eq("id", t.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      setEditing(null);
      await done("Konu güncellendi.");
    },
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("topics").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => done("Konu silindi."),
    onError: fail,
  });
  const rows = (topics.data ?? []).filter((t) => t.exam_type === exam && t.subject === subject);

  return (
    <div>
      {confirmation.dialog}
      <div className="grid max-w-md grid-cols-2 gap-2">
        <select aria-label="Sınav türü" className={selectClass} value={exam} onChange={(e) => isExam(e.target.value) && setExam(e.target.value)}>
          {EXAMS.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
        <select aria-label="Ders" className={selectClass} value={subject} onChange={(e) => isSubject(e.target.value) && setSubject(e.target.value)}>
          {SUBJECTS.map((x) => (
            <option key={x.key} value={x.key}>
              {x.label}
            </option>
          ))}
        </select>
      </div>
      <form
        className="mt-3 grid max-w-md grid-cols-[minmax(0,1fr)_auto] gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim().length >= 2) add.mutate();
        }}
      >
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={`${exam} ${subjectLabel(subject)} için yeni ünite`} aria-label="Yeni konu adı" maxLength={80} />
        <Button type="submit" disabled={name.trim().length < 2 || add.isPending}>
          Ekle
        </Button>
      </form>
      <div className="mt-4">
        {topics.isPending ? (
          <LoadingState />
        ) : topics.isError ? (
          <ErrorState message={topics.error.message} onRetry={() => void topics.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState icon={ShieldAlert} title="Bu derste ünite yok" text="Yukarıdan yeni ünite ekleyebilirsin." />
        ) : (
          <ul className="max-w-xl space-y-2">
            {rows.map((t) => (
              <li key={t.id} className="rounded-xl border border-border bg-card p-2.5">
                {editing?.id === t.id ? (
                  <form
                    className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (editing.name.trim().length >= 2) { const change = { ...editing }; confirmation.ask({ title: "Konu adı değiştirilsin mi?", description: `“${t.name}” konusu “${change.name}” olarak güncellenecek.`, onConfirm: () => rename.mutateAsync(change) }); }
                    }}
                  >
                    <Input value={editing.name} onChange={(e) => setEditing({ id: t.id, name: e.target.value })} aria-label="Konu adı" maxLength={80} autoFocus />
                    <Button type="submit" size="sm" disabled={rename.isPending}>
                      Kaydet
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>
                      Vazgeç
                    </Button>
                  </form>
                ) : (
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                    <span className="truncate text-sm font-medium">{t.name}</span>
                    <span className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setEditing({ id: t.id, name: t.name })}>
                        Düzenle
                      </Button>
                      <Button size="sm" variant="ghost" disabled={remove.isPending} onClick={() => confirmation.ask({ title: "Konu silinsin mi?", description: `“${t.name}” konusu kaldırılacak. Bu konuya bağlı sorular silinmez, konu bağlantıları kaldırılır.`, danger: true, confirmLabel: "Evet, sil", onConfirm: () => remove.mutateAsync(t.id) })}>
                        Sil
                      </Button>
                    </span>
                  </div>
                )}
                <SubtopicManager topicId={t.id} items={(subtopics.data ?? []).filter((x) => x.topic_id === t.id)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Only these RPCs can grant or remove coach access; each one checks the administrator role in the database. */
function Coaches() {
  const confirmation = useConfirmation();
  const qc = useQueryClient();
  const [newCoach, setNewCoach] = useState("");
  const [assign, setAssign] = useState<Record<string, string>>({});
  const coaches = useQuery({
    queryKey: ["admin", "coaches"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_coaches");
      if (error) throw new Error(error.message);
      return data;
    },
  });
  const idOf = async (username: string) => {
    const uname = username.trim().replace(/^@/, "").toLowerCase();
    const { data, error } = await supabase.from("profiles").select("id").eq("username", uname).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error(`@${uname} adında bir kullanıcı bulunamadı.`);
    return data.id;
  };
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ["admin"] }), qc.invalidateQueries({ queryKey: ["coach"] })]);
  const setCoach = useMutation({
    mutationFn: async ({ username, userId, on }: { username?: string; userId?: string; on: boolean }) => {
      const { error } = await supabase.rpc("admin_set_coach", { _user_id: userId ?? (await idOf(username ?? "")), _coach: on });
      if (error) throw new Error(error.message);
    },
    onSuccess: async (_d, v) => { setNewCoach(""); toast.success(v.on ? "Koç yetkisi verildi." : "Koç yetkisi kaldırıldı."); await refresh(); },
  });
  const assignStudent = useMutation({
    mutationFn: async ({ coachId, username }: { coachId: string; username: string }) => {
      const { error } = await supabase.rpc("admin_assign_student", { _coach_id: coachId, _student_id: await idOf(username) });
      if (error) throw new Error(error.message);
    },
    onSuccess: async (_d, v) => { setAssign((prev) => ({ ...prev, [v.coachId]: "" })); toast.success("Öğrenci koça atandı."); await refresh(); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <div>
      {confirmation.dialog}
      <form className="grid max-w-md grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); const username = newCoach.trim(); if (username) confirmation.ask({ title: "Koç yetkisi verilsin mi?", description: `${username} Koç Paneli’ne girebilecek, koç kodu oluşturabilecek ve kendisine bağlanan öğrencilerin denemelerini ve çalışma süresini görebilecek.`, confirmLabel: "Evet, koç yap", onConfirm: () => setCoach.mutateAsync({ username, on: true }) }); }}>
        <Input value={newCoach} onChange={(e) => setNewCoach(e.target.value)} placeholder="Kullanıcı adı" aria-label="Koç yapılacak kullanıcı adı" autoCapitalize="none" />
        <Button type="submit" disabled={!newCoach.trim()}>Koç ekle</Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">Koç Paneli’ne yalnızca sen ve burada yetki verdiğin koçlar girebilir.</p>
      <div className="mt-4">
        {coaches.isPending ? <LoadingState /> : coaches.isError ? <ErrorState message={coaches.error.message} onRetry={() => void coaches.refetch()} /> : coaches.data.length === 0 ? <EmptyState icon={Users} title="Henüz yetkili koç yok" text="Bir kullanıcı adını yazıp koç olarak ekleyebilirsin." /> : (
          <ul className="space-y-3">
            {coaches.data.map((c) => (
              <li key={c.user_id} className="rounded-2xl border border-border bg-card p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                  <p className="min-w-0 truncate text-sm font-semibold">{c.display_name || c.username} <span className="font-normal text-muted-foreground">@{c.username}</span></p>
                  <Button size="sm" variant="destructive" onClick={() => confirmation.ask({ title: "Koç yetkisi kaldırılsın mı?", description: `@${c.username} Koç Paneli’ne giremeyecek; koç kodu ve ${c.student_names.length} öğrenci bağlantısı kapatılacak. Öğrencilerin kayıtları silinmez.`, danger: true, confirmLabel: "Evet, kaldır", onConfirm: () => setCoach.mutateAsync({ userId: c.user_id, on: false }) })}>Yetkiyi kaldır</Button>
                </div>
                <p className="mt-1 break-words text-sm text-muted-foreground">{c.student_names.length ? `Öğrencileri: ${c.student_names.join(", ")}` : "Henüz öğrencisi yok."}</p>
                <form className="mt-3 grid max-w-md grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); const username = (assign[c.user_id] ?? "").trim(); if (username) assignStudent.mutate({ coachId: c.user_id, username }); }}>
                  <Input value={assign[c.user_id] ?? ""} onChange={(e) => setAssign((prev) => ({ ...prev, [c.user_id]: e.target.value }))} placeholder="Öğrencinin kullanıcı adı" aria-label={`@${c.username} için öğrenci kullanıcı adı`} autoCapitalize="none" />
                  <Button type="submit" variant="outline" disabled={assignStudent.isPending || !(assign[c.user_id] ?? "").trim()}>Öğrenci ata</Button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function AdminPage() {
  const { sekme } = Route.useSearch();
  const { user, isAdmin } = useAuth();
  const tab: TabKey = sekme ?? "istatistik";
  // The role check here only hides the screen; every admin action is enforced by the database rules.
  const role = useQuery({
    queryKey: ["is-admin", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", user?.id ?? "").eq("role", "admin");
      if (error) throw new Error(error.message);
      return data.length > 0;
    },
    enabled: !!user,
  });
  if (!user || role.isPending) return <LoadingState />;
  if (!isAdmin && role.data !== true) {
    return <EmptyState icon={ShieldAlert} title="Bu sayfa yalnızca yöneticilere açık" text="Yönetici yetkin yok." />;
  }
  return (
    <div>
      <h1 className="text-2xl font-extrabold tracking-tight">Yönetim paneli</h1>
      <nav aria-label="Yönetim bölümleri" className="mt-4 flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((t) => (
          <Link
            key={t.key}
            to="/yonetim"
            search={t.key === "istatistik" ? {} : { sekme: t.key }}
            aria-current={t.key === tab ? "page" : undefined}
            className={`shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium ${t.key === tab ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <div className="mt-5">{tab === "istatistik" ? <Stats /> : tab === "bildirilenler" ? <Reports /> : tab === "kullanicilar" ? <UsersTab /> : tab === "koclar" ? <Coaches /> : tab === "kaynaklar" ? <Sources /> : <Topics />}</div>
    </div>
  );
}
