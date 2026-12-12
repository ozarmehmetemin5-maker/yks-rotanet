import { supabase } from "@/integrations/supabase/client";
import { fetchCollections, fetchQuestionsByIds, fetchReactionIds, fetchSolutions, type QuestionItem, type Solution } from "./data";
import { fetchImageBlob } from "./storage";
import { subjectLabel } from "./constants";

export type ExportFile = { blob: Blob; filename: string };

export const ARCHIVE_FORMAT_VERSION = 2;

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function deliverFile({ blob, filename }: ExportFile) {
  const file = new File([blob], filename, { type: blob.type });
  const touch = matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return;
    }
  }
  downloadBlob(blob, filename);
}

export function slugify(text: string): string {
  const map: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };
  const s = text
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşü]/g, (c) => map[c] ?? c)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return s || "soru";
}

function extOf(path: string): string {
  const m = /\.([a-z0-9]+)(?:\?|$)/i.exec(path);
  return m?.[1]?.toLowerCase() ?? "jpg";
}

export async function buildImageFile(path: string, name: string): Promise<ExportFile> {
  const blob = await fetchImageBlob(path);
  return { blob, filename: `${name}.${extOf(path)}` };
}

async function blobToPng(blob: Blob): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("Görsel işlenemedi");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const out = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.9));
    if (!out) throw new Error("Görsel işlenemedi");
    return { bytes: new Uint8Array(await out.arrayBuffer()), width: c.width, height: c.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

type TextLine = { text: string; size: number; bold?: boolean; color?: string; gap?: number };

// Text is drawn on a canvas so Turkish letters render correctly without shipping a font file inside the PDF.
async function textBlockToImage(lines: TextLine[], widthPx: number): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) return null;
  const font = (l: TextLine) => `${l.bold ? "700" : "400"} ${l.size}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const rows: Array<{ text: string; line: TextLine; y: number }> = [];
  let y = 0;
  for (const l of lines) {
    probe.font = font(l);
    y += l.gap ?? 0;
    for (const para of l.text.split("\n")) {
      let cur = "";
      for (const word of para.split(" ")) {
        const test = cur ? `${cur} ${word}` : word;
        if (cur && probe.measureText(test).width > widthPx) {
          y += l.size * 1.4;
          rows.push({ text: cur, line: l, y });
          cur = word;
        } else cur = test;
      }
      y += l.size * 1.4;
      rows.push({ text: cur, line: l, y });
    }
  }
  if (rows.length === 0) return null;
  const c = document.createElement("canvas");
  c.width = widthPx;
  c.height = Math.ceil(y + 10);
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.textBaseline = "alphabetic";
  for (const r of rows) {
    ctx.font = font(r.line);
    ctx.fillStyle = r.line.color ?? "#16234d";
    ctx.fillText(r.text, 0, r.y - r.line.size * 0.3);
  }
  const out = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
  if (!out) return null;
  return { bytes: new Uint8Array(await out.arrayBuffer()), width: c.width, height: c.height };
}

export async function buildQuestionsPdf(questions: QuestionItem[], name: string): Promise<ExportFile> {
  if (questions.length === 0) throw new Error("PDF için en az bir soru seçmelisin.");
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  pdf.setTitle(name);
  pdf.setCreator("SoruKampüs");
  const W = 595;
  const H = 842;
  const M = 40;
  const CW = W - M * 2;
  await document.fonts.ready.catch(() => undefined);

  for (const q of questions) {
    let page = pdf.addPage([W, H]);
    let y = H - M;
    const place = async (img: { bytes: Uint8Array; width: number; height: number }, kind: "png" | "jpg", maxW: number) => {
      const emb = kind === "png" ? await pdf.embedPng(img.bytes) : await pdf.embedJpg(img.bytes);
      let w = Math.min(maxW, CW);
      let h = (img.height / img.width) * w;
      const maxH = H - M * 2;
      if (h > maxH) {
        h = maxH;
        w = (img.width / img.height) * h;
      }
      if (y - h < M) {
        page = pdf.addPage([W, H]);
        y = H - M;
      }
      page.drawImage(emb, { x: M, y: y - h, width: w, height: h });
      y -= h + 12;
    };
    const text = async (lines: TextLine[]) => {
      const img = await textBlockToImage(lines, CW * 2);
      if (img) await place(img, "png", CW);
    };

    const meta = [q.exam_type, subjectLabel(q.subject), q.topic?.name].filter(Boolean).join(" · ");
    const by = `@${q.author?.username ?? "kullanıcı"} · ${new Date(q.created_at).toLocaleDateString("tr-TR")}`;
    const head: TextLine[] = [
      { text: q.title, size: 36, bold: true },
      { text: `${meta}  —  ${by}`, size: 22, color: "#51618f", gap: 6 },
    ];
    if (q.description) head.push({ text: q.description, size: 24, gap: 14 });
    await text(head);
    for (const im of q.images) await place(await blobToPng(await fetchImageBlob(im.path)), "jpg", CW);

    const solutions = await fetchSolutions(q.id);
    for (const [si, s] of solutions.entries()) {
      await text([{ text: `Çözüm ${si + 1} — @${s.author?.username ?? "kullanıcı"}`, size: 28, bold: true, gap: 16 }]);
      for (const [i, st] of s.steps.entries()) {
        if (st.content) await text([{ text: `${i + 1}. adım: ${st.content}`, size: 24 }]);
        if (st.image_path) await place(await blobToPng(await fetchImageBlob(st.image_path)), "jpg", CW);
      }
    }
  }
  const bytes = await pdf.save();
  return { blob: new Blob([bytes as BlobPart], { type: "application/pdf" }), filename: `${slugify(name)}.pdf` };
}

type ArchiveQuestion = {
  difficulty: string | null;
  id: string;
  exam_type: string;
  subject: string;
  topic: string | null;
  title: string;
  description: string | null;
  status: string;
  created_at: string;
  images: Array<{ position: number; file: string }>;
  solutions: Array<{ created_at: string; steps: Array<{ position: number; content: string | null; file: string | null }> }>;
};

/** Collects only the signed-in user's own data. Image blobs are returned when `withImages` is set. */
async function collectArchive(userId: string, withImages: boolean) {
  const { data: session } = await supabase.auth.getUser();
  if (session.user?.id !== userId) throw new Error("Yalnızca kendi verilerini dışa aktarabilirsin.");

  const [profile, own, likes, bookmarks, collections, study, focus, trials] = await Promise.all([
    supabase.from("profiles").select("username,display_name,bio,created_at,package,daily_goal_minutes,weekly_goal_minutes").eq("id", userId).single(),
    supabase.from("questions").select("id").eq("user_id", userId).order("created_at", { ascending: false }),
    fetchReactionIds("likes", userId),
    fetchReactionIds("bookmarks", userId),
    fetchCollections(userId),
    supabase.from("study_sessions").select("id,study_date,minutes,source,note,focus_session_id").eq("user_id", userId).order("study_date").limit(5000),
    supabase.from("focus_sessions").select("id,mode,target_minutes,started_at,ended_at,elapsed_seconds,focused_seconds,distraction_count,events,subject_name,subject_color").eq("user_id", userId).order("started_at").limit(2000),
    supabase.from("trial_exams").select("track,position,publisher,exam_date,duration_minutes,errors").eq("user_id", userId).order("track").order("position"),
  ]);
  if (profile.error || own.error || study.error || focus.error || trials.error) throw new Error("Arşiv verileri okunamadı.");
  const questions = await fetchQuestionsByIds(own.data.map((r) => r.id));
  const files = new Map<string, Blob>();
  const outQuestions: ArchiveQuestion[] = [];

  const take = async (path: string, name: string): Promise<string> => {
    const file = `gorseller/${name}.${extOf(path)}`;
    if (withImages) files.set(file, await fetchImageBlob(path));
    return file;
  };

  for (const q of questions) {
    const base = `${slugify(q.title)}-${q.id.slice(0, 8)}`;
    const images: ArchiveQuestion["images"] = [];
    for (const [i, im] of q.images.entries()) images.push({ position: i, file: await take(im.path, `${base}/soru-${i + 1}`) });
    const allSolutions: Solution[] = await fetchSolutions(q.id);
    const mine = allSolutions.filter((s) => s.user_id === userId);
    const solutions: ArchiveQuestion["solutions"] = [];
    for (const [si, s] of mine.entries()) {
      const steps: ArchiveQuestion["solutions"][number]["steps"] = [];
      for (const [i, st] of s.steps.entries()) {
        steps.push({ position: i, content: st.content, file: st.image_path ? await take(st.image_path, `${base}/cozum-${si + 1}-adim-${i + 1}`) : null });
      }
      solutions.push({ created_at: s.created_at, steps });
    }
    outQuestions.push({
      difficulty: q.difficulty,
      id: q.id,
      exam_type: q.exam_type,
      subject: q.subject,
      topic: q.topic?.name ?? null,
      title: q.title,
      description: q.description,
      status: q.status,
      created_at: q.created_at,
      images,
      solutions,
    });
  }

  const json = {
    format: "sorukampus-arsiv",
    version: ARCHIVE_FORMAT_VERSION,
    exported_at: new Date().toISOString(),
    profile: profile.data,
    questions: outQuestions,
    liked_question_ids: likes,
    saved_question_ids: bookmarks,
    collections: collections.map((c) => ({ name: c.name, created_at: c.created_at, question_ids: c.questionIds })),
    study_sessions: study.data,
    focus_sessions: focus.data,
    trial_exams: trials.data,
  };
  return { json, files };
}

export async function buildArchiveJson(userId: string): Promise<ExportFile> {
  const { json } = await collectArchive(userId, false);
  return { blob: new Blob([JSON.stringify(json, null, 2)], { type: "application/json" }), filename: "sorukampus-arsiv.json" };
}

export async function buildArchiveZip(userId: string): Promise<ExportFile> {
  const { json, files } = await collectArchive(userId, true);
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  zip.file("arsiv.json", JSON.stringify(json, null, 2));
  for (const [name, blob] of files) zip.file(name, blob);
  const blob = await zip.generateAsync({ type: "blob" });
  return { blob: new Blob([blob], { type: "application/zip" }), filename: "sorukampus-arsiv.zip" };
}

export async function buildImagesZip(q: QuestionItem, solutions: Solution[]): Promise<ExportFile> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const [i, im] of q.images.entries()) zip.file(`soru-${i + 1}.${extOf(im.path)}`, await fetchImageBlob(im.path));
  for (const [si, s] of solutions.entries()) {
    for (const [i, st] of s.steps.entries()) {
      if (st.image_path) zip.file(`cozum-${si + 1}-adim-${i + 1}.${extOf(st.image_path)}`, await fetchImageBlob(st.image_path));
    }
  }
  const blob = await zip.generateAsync({ type: "blob" });
  return { blob: new Blob([blob], { type: "application/zip" }), filename: `${slugify(q.title)}-gorseller.zip` };
}
