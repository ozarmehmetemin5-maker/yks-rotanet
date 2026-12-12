import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { BookOpen, Calculator as CalculatorIcon, Coffee, ExternalLink, FileText, Flame, Moon, NotebookPen, Play, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { calculate, clockFull, DICTIONARY_URL, formatResult, MAX_LINKS, rankGroup, safeLink, SUBJECT_COLORS, subjectColor, subjectError, TOOLS, type FocusSettings, type GroupRow, type GroupStatus, type Subject, type SubjectColor, type ToolKey } from "@/lib/focus";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "./common";

export const FOCUS_CARD = "min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5";
export const Dot = ({ color, className = "size-3" }: { color: string; className?: string }) => <span aria-hidden="true" className={`inline-block shrink-0 rounded-full ${className}`} style={{ backgroundColor: subjectColor(color) }} />;

/** One row per subject with its own total for today and its own start button. */
export function SubjectPanel({ subjects, custom, totals, onStart, onAdd, onRemove }: { subjects: Subject[]; custom: Subject[]; totals: Map<string, number>; onStart: (s: Subject) => void; onAdd: (s: Subject) => void; onRemove: (name: string) => void }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState<SubjectColor>("6");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const error = subjectError(name, custom);
    if (error) return void toast.error(error);
    onAdd({ name: name.trim(), color });
    setName("");
    setAdding(false);
  };
  return (
    <section className={FOCUS_CARD} aria-labelledby="focus-subjects">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h2 id="focus-subjects" className="truncate text-base font-bold tracking-tight">Derslerim</h2>
        <Button size="sm" variant="outline" onClick={() => setAdding((v) => !v)}><Plus className="size-4" /> Ders Ekle</Button>
      </div>
      {adding ? (
        <form onSubmit={submit} className="mt-3 space-y-3 rounded-xl border border-border bg-background p-3">
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Ders adı (ör. AYT Biyoloji)" aria-label="Ders adı" className="text-base" />
          <div role="radiogroup" aria-label="Ders rengi" className="flex flex-wrap gap-2">
            {SUBJECT_COLORS.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={`Renk ${c}`} onClick={() => setColor(c)} className={`size-9 cursor-pointer rounded-full border-2 transition-transform active:scale-90 ${color === c ? "scale-110 border-foreground" : "border-transparent"}`} style={{ backgroundColor: subjectColor(c) }} />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="ghost" onClick={() => setAdding(false)}>Vazgeç</Button>
            <Button type="submit">Dersi ekle</Button>
          </div>
        </form>
      ) : null}
      <ul className="mt-3 divide-y divide-border">
        {subjects.map((s) => (
          <li key={s.name} className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 py-2.5">
            <Dot color={s.color} />
            <span className="min-w-0 truncate text-[15px] font-semibold">{s.name}</span>
            <span className="font-digital text-base tabular-nums text-muted-foreground">{clockFull(totals.get(s.name) ?? 0)}</span>
            <span className="flex items-center gap-1">
              {s.custom ? <button type="button" aria-label={`${s.name} dersini sil`} onClick={() => onRemove(s.name)} className="grid size-9 cursor-pointer place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><Trash2 className="size-4" /></button> : null}
              <button type="button" aria-label={`${s.name} sayacını başlat`} onClick={() => onStart(s)} className="grid size-11 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground shadow-glow transition-transform active:scale-90"><Play className="size-5 translate-x-px" /></button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Which tools may be opened while the stopwatch runs, plus the student's own shortcuts. */
export function ToolsPanel({ settings, onChange }: { settings: FocusSettings; onChange: (next: FocusSettings) => void }) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const toggle = (key: string) => onChange({ ...settings, tools: settings.tools.includes(key) ? settings.tools.filter((t) => t !== key) : [...settings.tools, key] });
  const add = (e: FormEvent) => {
    e.preventDefault();
    const href = safeLink(url);
    if (!name.trim()) return void toast.error("Kısayola bir ad yaz.");
    if (!href) return void toast.error("Geçerli bir adres yaz (ör. https://ornek.com).");
    if (settings.links.length >= MAX_LINKS) return void toast.error(`En fazla ${MAX_LINKS} kısayol ekleyebilirsin.`);
    onChange({ ...settings, links: [...settings.links, { name: name.trim().slice(0, 30), url: href }] });
    setName("");
    setUrl("");
  };
  return (
    <section className={FOCUS_CARD} aria-labelledby="focus-tools">
      <h2 id="focus-tools" className="text-base font-bold tracking-tight">İzin Verilen Uygulamalar / Araçlar</h2>
      <p className="mt-1 text-sm text-muted-foreground">Sayaç çalışırken yalnızca işaretlediklerin açılabilir; başka bir yere geçersen sayaç durur.</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {TOOLS.map((t) => (
          <li key={t.key}>
            <label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-xl border border-border bg-background px-3 py-2.5">
              <input type="checkbox" checked={settings.tools.includes(t.key)} onChange={() => toggle(t.key)} className="mt-1 size-4 accent-primary" />
              <span className="min-w-0"><span className="block truncate text-sm font-semibold">{t.label}</span><span className="block truncate text-xs text-muted-foreground">{t.hint}</span></span>
            </label>
          </li>
        ))}
      </ul>
      <h3 className="mt-4 text-sm font-semibold">Kendi izinli kısayolların</h3>
      {settings.links.length ? (
        <ul className="mt-2 space-y-1.5">
          {settings.links.map((l) => (
            <li key={l.url + l.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-sm">
              <span className="min-w-0"><span className="block truncate font-semibold">{l.name}</span><span className="block truncate text-xs text-muted-foreground">{l.url}</span></span>
              <button type="button" aria-label={`${l.name} kısayolunu sil`} onClick={() => onChange({ ...settings, links: settings.links.filter((x) => x !== l) })} className="grid size-9 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"><Trash2 className="size-4" /></button>
            </li>
          ))}
        </ul>
      ) : <p className="mt-1 text-xs text-muted-foreground">Henüz kısayol eklemedin.</p>}
      <form onSubmit={add} className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto]">
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="Ad (ör. Video dersim)" aria-label="Kısayol adı" className="text-base" />
        <Input value={url} onChange={(e) => setUrl(e.target.value)} maxLength={300} inputMode="url" placeholder="https://…" aria-label="Kısayol adresi" className="text-base" />
        <Button type="submit" variant="outline"><Plus className="size-4" /> Ekle</Button>
      </form>
      <p className="mt-3 text-xs text-muted-foreground">Tarayıcı yalnızca bu sayfadan ayrıldığını bildirir: ayrılınca sayaç durur ve ihlal yazılır. Bu ekran telefonundaki uygulamaları kapatamaz ya da engelleyemez; izinli bir kısayolu açtığında sayaç çalışmaya devam eder.</p>
    </section>
  );
}

const STATUS: Record<GroupStatus, { label: string; icon: ReactNode }> = {
  studying: { label: "Çalışıyor", icon: <Flame className="flame size-5 text-primary" aria-hidden="true" /> },
  break: { label: "Molada", icon: <Coffee className="size-5 text-gold" aria-hidden="true" /> },
  offline: { label: "Çevrimdışı", icon: <Moon className="size-5 text-muted-foreground/60" aria-hidden="true" /> },
};

/** Arena members ordered by today's focus time, with the signed-in student's own row kept live. */
export function GroupPanel({ rows, me, inArena }: { rows: GroupRow[]; me: GroupRow; inArena: boolean }) {
  const ranked = rankGroup([...rows.filter((r) => r.user_id !== me.user_id), me]);
  return (
    <section className={FOCUS_CARD} aria-labelledby="focus-group">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h2 id="focus-group" className="truncate text-base font-bold tracking-tight">Canlı Çalışma Grubu</h2>
        <span className="text-xs font-semibold text-muted-foreground">{ranked.filter((r) => r.status === "studying").length} kişi çalışıyor</span>
      </div>
      {inArena ? null : <p className="mt-2 rounded-xl border border-border bg-background px-3 py-2 text-xs text-muted-foreground">Grupta sen de görünmek için <Link to="/arena" className="font-semibold text-primary underline-offset-2 hover:underline">Çalışma Arenası’na katıl</Link>. Şu an sırandaki yerini yalnızca sen görüyorsun.</p>}
      <ol className="mt-3 space-y-1.5">
        {ranked.map((r, i) => {
          const mine = r.user_id === me.user_id;
          const st = STATUS[r.status];
          return (
            <li key={r.user_id} aria-current={mine ? "true" : undefined} className={`grid grid-cols-[1.5rem_auto_minmax(0,1fr)_auto_auto] items-center gap-2.5 rounded-xl border px-3 py-2 ${mine ? "border-primary/70 bg-primary/10" : "border-border bg-background"}`}>
              <span className="text-center text-sm font-bold tabular-nums text-muted-foreground">{i + 1}</span>
              <UserAvatar src={null} name={r.display_name} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{r.display_name}{mine ? " (Sen)" : ""}</span>
                <span className="block truncate text-xs text-muted-foreground">{st.label}{r.status !== "offline" && r.subject_name ? ` · ${r.subject_name}` : ""}</span>
              </span>
              <span className="font-digital text-sm tabular-nums">{clockFull(r.today_seconds)}</span>
              <span title={st.label}>{st.icon}<span className="sr-only">{st.label}</span></span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const KEYS = ["7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "−", "0", ",", "(", ")"];
export function Calculator() {
  const [text, setText] = useState("");
  const result = calculate(text);
  return (
    <div>
      <output aria-label="Hesap" className="block min-h-16 rounded-xl bg-background px-3 py-2 text-right">
        <span className="block min-h-5 truncate text-sm text-muted-foreground">{text || "0"}</span>
        <span className="font-digital block truncate text-2xl">{text ? (result === null ? "—" : formatResult(result)) : "0"}</span>
      </output>
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {KEYS.map((k) => <button key={k} type="button" onClick={() => setText((t) => (t + k).slice(0, 60))} className="h-11 cursor-pointer rounded-xl bg-muted text-lg font-semibold transition-transform active:scale-95">{k}</button>)}
        <button type="button" onClick={() => setText("")} className="h-11 cursor-pointer rounded-xl bg-muted text-sm font-semibold active:scale-95">Temizle</button>
        <button type="button" aria-label="Son karakteri sil" onClick={() => setText((t) => t.slice(0, -1))} className="h-11 cursor-pointer rounded-xl bg-muted text-lg font-semibold active:scale-95">⌫</button>
        <button type="button" aria-label="Topla" onClick={() => setText((t) => (t + "+").slice(0, 60))} className="h-11 cursor-pointer rounded-xl bg-muted text-lg font-semibold active:scale-95">+</button>
        <button type="button" aria-label="Sonucu yaz" onClick={() => { if (result !== null) setText(formatResult(result)); }} className="h-11 cursor-pointer rounded-xl bg-primary text-lg font-bold text-primary-foreground active:scale-95">=</button>
      </div>
    </div>
  );
}

function NotePad({ note, onSave }: { note: string; onSave: (note: string) => void }) {
  const [text, setText] = useState(note);
  return (
    <div>
      <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 4000))} rows={8} aria-label="Konu özeti notların" placeholder="Formüller, kurallar, kısa özetler…" className="w-full rounded-xl border border-input bg-background p-3 text-base outline-hidden focus-visible:ring-3 focus-visible:ring-ring/50" />
      <Button size="sm" className="mt-2" disabled={text === note} onClick={() => onSave(text)}>Özeti kaydet</Button>
    </div>
  );
}

/** Shows a PDF or picture from the device; the file never leaves the device. */
function DocumentViewer({ onPick }: { onPick: () => void }) {
  const [doc, setDoc] = useState<{ url: string; pdf: boolean; name: string } | null>(null);
  useEffect(() => () => { if (doc) URL.revokeObjectURL(doc.url); }, [doc]);
  return (
    <div>
      <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold hover:bg-muted">
        <FileText className="size-4" /> Dosya seç
        <input type="file" accept="application/pdf,image/*" className="sr-only" onClick={onPick} onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) setDoc({ url: URL.createObjectURL(file), pdf: file.type === "application/pdf", name: file.name });
        }} />
      </label>
      {doc ? (
        <div className="mt-3">
          <p className="truncate text-xs text-muted-foreground">{doc.name}</p>
          {doc.pdf ? <iframe title={doc.name} src={doc.url} className="mt-1 h-[60vh] w-full rounded-xl border border-border bg-background" /> : <img src={doc.url} alt={doc.name} className="mt-1 max-h-[60vh] w-full rounded-xl object-contain" />}
        </div>
      ) : <p className="mt-2 text-xs text-muted-foreground">PDF ya da görsel seç; dosya yalnızca bu cihazda açılır, kaydedilmez.</p>}
    </div>
  );
}

const TOOL_ICON: Record<ToolKey, typeof BookOpen> = { hesap: CalculatorIcon, sozluk: BookOpen, ozet: NotebookPen, belge: FileText };

/** The allowed tools inside the focus screen. Outside links and the file picker call onAllowedLeave first. */
export function ToolDock({ settings, onAllowedLeave, onSaveNote }: { settings: FocusSettings; onAllowedLeave: () => void; onSaveNote: (note: string) => void }) {
  const [open, setOpen] = useState<ToolKey | null>(null);
  const tools = TOOLS.filter((t) => settings.tools.includes(t.key));
  if (!tools.length && !settings.links.length) return <p className="text-xs text-muted-foreground">Bu oturumda izin verilen araç yok.</p>;
  const chip = "inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-3.5 text-sm font-semibold transition-colors hover:border-primary/60";
  return (
    <div className="w-full">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">İzinli araçlar</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {tools.map((t) => {
          const Icon = TOOL_ICON[t.key];
          return t.key === "sozluk" ? (
            <a key={t.key} href={DICTIONARY_URL} target="_blank" rel="noopener noreferrer" onClick={onAllowedLeave} className={chip}><Icon className="size-4" /> {t.label} <ExternalLink className="size-3.5 text-muted-foreground" /></a>
          ) : (
            <button key={t.key} type="button" aria-pressed={open === t.key} onClick={() => setOpen(open === t.key ? null : t.key)} className={`${chip} ${open === t.key ? "border-primary text-primary" : ""}`}><Icon className="size-4" /> {t.label}</button>
          );
        })}
        {settings.links.map((l) => <a key={l.url + l.name} href={l.url} target="_blank" rel="noopener noreferrer" onClick={onAllowedLeave} className={chip}><span className="max-w-40 truncate">{l.name}</span> <ExternalLink className="size-3.5 text-muted-foreground" /></a>)}
      </div>
      {open ? (
        <div className="animate-fade-up mt-3 rounded-2xl border border-border bg-card p-3 text-left">
          <div className="mb-2 grid grid-cols-[minmax(0,1fr)_auto] items-center">
            <h3 className="truncate text-sm font-bold">{TOOLS.find((t) => t.key === open)?.label}</h3>
            <button type="button" aria-label="Aracı kapat" onClick={() => setOpen(null)} className="grid size-8 cursor-pointer place-items-center rounded-full hover:bg-muted"><X className="size-4" /></button>
          </div>
          {open === "hesap" ? <Calculator /> : open === "ozet" ? <NotePad note={settings.note} onSave={onSaveNote} /> : <DocumentViewer onPick={onAllowedLeave} />}
        </div>
      ) : null}
    </div>
  );
}
