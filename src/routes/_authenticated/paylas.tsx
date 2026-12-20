import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { showPoints } from "@/components/points-float";
import { POINTS } from "@/lib/progress";
import { supabase } from "@/integrations/supabase/client";
import { fetchQuestion, fetchSubtopics, fetchTopics } from "@/lib/data";
import { parseVideoLink } from "@/lib/growth";
import { youtubeWatchUrl } from "@/lib/video-rules";
import { isDifficulty, type Difficulty, EXAMS, SUBJECTS, type Exam, type SubjectKey, isExam, isSubject } from "@/lib/constants";
import { MAX_IMAGES_PER_QUESTION } from "@/lib/image-rules";
import { removeImages, uploadImage } from "@/lib/storage";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useConfirmation } from "@/components/confirmation";
import { ErrorState, LoadingState } from "@/components/common";
import { ImagePicker, type PickedImage } from "@/components/image-picker";
import { DifficultyPicker } from "@/components/difficulty-stars";
import { hasSolutionContent, saveSolution, SolutionEditor, type StepDraft } from "@/components/solution-editor";
import { emptyVideo, type VideoDraft } from "@/components/solution-video";
import { emptyQuestionVideo, questionVideoChanged, questionVideoProblem, QuestionVideoField, saveQuestionVideo, type QuestionVideoDraft } from "@/components/question-solution-video";

export const Route = createFileRoute("/_authenticated/paylas")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { duzenle?: string } => {
    const v = s["duzenle"];
    return typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? { duzenle: v } : {};
  },
  head: () => ({
    meta: [
      { title: "Soru paylaş – Rotanet" },
      { name: "description", content: "TYT, AYT veya Maarif sorunun fotoğrafını yükle, dersini ve konusunu seç, istersen çözümünü ekle." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Soru paylaş – Rotanet" },
      { property: "og:description", content: "Sorunun fotoğrafını yükle ve toplulukla paylaş." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SharePage,
});

const selectClass = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm";

function SharePage() {
  const { duzenle } = Route.useSearch();
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirmation = useConfirmation();
  const topics = useQuery({ queryKey: ["topics"], queryFn: fetchTopics });
  const subtopics = useQuery({ queryKey: ["topics", "sub"], queryFn: fetchSubtopics });
  const existing = useQuery({ queryKey: ["question", duzenle, "edit"], queryFn: () => fetchQuestion(duzenle ?? ""), enabled: !!duzenle });

  const [exam, setExam] = useState<Exam>("TYT");
  const [subject, setSubject] = useState<SubjectKey>("matematik");
  const [difficulty, setDifficulty] = useState<Difficulty | "">("");
  const [topicId, setTopicIdRaw] = useState("");
  const [subtopicId, setSubtopicId] = useState("");
  // Changing the unit always clears the topic under it.
  const setTopicId = (id: string) => { setTopicIdRaw(id); setSubtopicId(""); };
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [videoLink, setVideoLink] = useState("");
  const [images, setImages] = useState<PickedImage[]>([]);
  const [steps, setSteps] = useState<StepDraft[]>([]);
  const [video, setVideo] = useState<VideoDraft>(emptyVideo);
  const [qVideo, setQVideo] = useState<QuestionVideoDraft>(emptyQuestionVideo);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);

  useEffect(() => {
    const q = existing.data;
    if (!q || loadedId === q.id) return;
    setLoadedId(q.id);
    if (isExam(q.exam_type)) setExam(q.exam_type);
    if (isSubject(q.subject)) setSubject(q.subject);
    setDifficulty(isDifficulty(q.difficulty) ? q.difficulty : "");
    setTopicIdRaw(q.topic?.id ?? "");
    setSubtopicId(q.subtopic?.id ?? "");
    setTitle(q.title);
    setDescription(q.description ?? "");
    setVideoLink(q.youtube_id ? youtubeWatchUrl(q.youtube_id) : (q.instagram_url ?? ""));
    setImages(q.images.map((im) => ({ key: im.id, file: null, path: im.path, preview: im.url ?? "" })));
  }, [existing.data, loadedId]);

  if (!user) return <LoadingState />;
  if (duzenle && existing.isPending) return <LoadingState />;
  if (duzenle && (existing.isError || !existing.data || existing.data.user_id !== user.id)) {
    return <ErrorState message="Bu soruyu düzenleyemezsin ya da soru bulunamadı." />;
  }

  const topicOptions = (topics.data ?? []).filter((t) => t.exam_type === exam && t.subject === subject);
  const subOptions = (subtopics.data ?? []).filter((x) => x.topic_id === topicId);

  const submit = async (status: "published" | "draft") => {
    if (title.trim().length < 3) {
      toast.error("Başlık en az 3 karakter olmalı.");
      return;
    }
    const link = parseVideoLink(videoLink);
    if (!link) {
      toast.error("Video linki bir YouTube ya da Instagram gönderi linki olmalı.");
      return;
    }
    if (images.length === 0) {
      toast.error("En az bir soru görseli eklemelisin.");
      return;
    }
    const videoProblem = isAdmin ? questionVideoProblem(qVideo, Boolean(existing.data?.video_url)) : null;
    if (videoProblem) {
      toast.error(videoProblem);
      return;
    }
    setBusy(true);
    const uploaded: string[] = [];
    let createdId: string | null = null;
    try {
      const fields = { difficulty: difficulty || null, exam_type: exam, subject, topic_id: topicId || null, subtopic_id: (topicId && subtopicId) || null, ...link, title: title.trim(), description: description.trim() || null, status };
      let questionId: string;
      if (duzenle) {
        const { error } = await supabase.from("questions").update(fields).eq("id", duzenle);
        if (error) throw new Error(error.message);
        questionId = duzenle;
      } else {
        const { data, error } = await supabase.from("questions").insert({ ...fields, user_id: user.id }).select("id").single();
        if (error) throw new Error(error.message.includes("row-level") ? "Paylaşım yapılamadı. Hesabın kısıtlanmış olabilir." : error.message);
        questionId = data.id;
        createdId = data.id;
      }

      const finalPaths: string[] = [];
      for (const im of images) {
        if (im.file) {
          const path = await uploadImage(user.id, "soru", im.file);
          uploaded.push(path);
          finalPaths.push(path);
        } else if (im.path) finalPaths.push(im.path);
      }
      const before = existing.data?.images.map((i) => i.path) ?? [];
      if (duzenle) {
        const del = await supabase.from("question_images").delete().eq("question_id", questionId);
        if (del.error) throw new Error(del.error.message);
      }
      const ins = await supabase.from("question_images").insert(finalPaths.map((path, position) => ({ question_id: questionId, user_id: user.id, path, position })));
      if (ins.error) throw new Error(ins.error.message);
      await removeImages(before.filter((p) => !finalPaths.includes(p)));

      if (isAdmin && questionVideoChanged(qVideo)) {
        try {
          await saveQuestionVideo(user.id, { id: questionId, video_url: existing.data?.video_url ?? null, video_poster: existing.data?.video_poster ?? null }, qVideo, setUploadPct);
        } catch (e) {
          toast.error(`Soru kaydedildi ama çözüm videosu eklenemedi: ${e instanceof Error ? e.message : "bilinmeyen hata"} Videoyu soru sayfasından tekrar ekleyebilirsin.`);
        }
      }

      if (!duzenle && hasSolutionContent(steps, video)) {
        try {
          await saveSolution(user.id, questionId, steps, video);
        } catch {
          toast.error("Soru kaydedildi ama çözüm eklenemedi. Çözümü soru sayfasından tekrar ekleyebilirsin.");
        }
      }
      await Promise.all([qc.invalidateQueries({ queryKey: ["questions"] }), qc.invalidateQueries({ queryKey: ["question"] }), qc.invalidateQueries({ queryKey: ["archive"] })]);
      toast.success(status === "draft" ? "Taslak kaydedildi." : duzenle ? "Soru güncellendi." : "Sorun paylaşıldı.");
      if (!duzenle && status !== "draft") showPoints(POINTS.question);
      void qc.invalidateQueries({ queryKey: ["study", "progress"] });
      await navigate({ to: "/soru/$id", params: { id: questionId } });
    } catch (e) {
      if (createdId) await supabase.from("questions").delete().eq("id", createdId);
      await removeImages(uploaded);
      toast.error(e instanceof Error ? e.message : "Soru kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  };

  const requestSubmit = (status: "published" | "draft") => {
    if (!duzenle) { void submit(status); return; }
    confirmation.ask({ title: status === "published" ? "Soru yayınlansın mı?" : "Soru taslağa alınsın mı?",
      description: `“${title}” için değişiklikler kaydedilecek. ${status === "published" ? "Soru herkes tarafından görülebilecek." : "Soru yalnızca sana ve yöneticilere görünür olacak."}`,
      confirmLabel: "Evet, kaydet", onConfirm: () => submit(status) });
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    requestSubmit("published");
  };

  return (
    <div className="mx-auto max-w-2xl">
      {confirmation.dialog}
      <h1 className="text-2xl font-extrabold tracking-tight">{duzenle ? "Soruyu düzenle" : "Soru paylaş"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">Sorunun fotoğrafını ekle, dersini seç ve paylaş. Çözüm eklemek isteğe bağlı.</p>

      <form onSubmit={onSubmit} className="mt-5 space-y-5">
        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="mb-3 font-semibold">Soru görselleri</h2>
          <ImagePicker label="Soru görseli" images={images} max={MAX_IMAGES_PER_QUESTION} onChange={setImages} />
        </section>

        <section className="space-y-4 rounded-2xl border border-border bg-card p-4">
          <div className="space-y-1.5">
            <Label htmlFor="q-title">Başlık</Label>
            <Input id="q-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} placeholder="Örn. Türev – maksimum alan sorusu" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="q-desc">Açıklama (isteğe bağlı)</Label>
            <Textarea id="q-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} rows={3} placeholder="Nerede takıldığını yazabilirsin." />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="q-video">YouTube / Instagram video linki (isteğe bağlı)</Label>
            <Input id="q-video" type="url" inputMode="url" value={videoLink} onChange={(e) => setVideoLink(e.target.value)} maxLength={200} placeholder="https://www.youtube.com/watch?v=… ya da instagram.com/reel/…" aria-invalid={!parseVideoLink(videoLink)} />
            {parseVideoLink(videoLink) ? <p className="text-xs text-muted-foreground">Soru bir videondan geliyorsa linkini ekle; video soru sayfasında oynar.</p> : <p role="alert" className="text-xs text-destructive">Bu bir YouTube ya da Instagram gönderi linki gibi görünmüyor.</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="q-exam">Sınav türü</Label>
              <select id="q-exam" className={selectClass} value={exam} onChange={(e) => { if (isExam(e.target.value)) { setExam(e.target.value); setTopicId(""); } }}>
                {EXAMS.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-subject">Ders</Label>
              <select id="q-subject" className={selectClass} value={subject} onChange={(e) => { if (isSubject(e.target.value)) { setSubject(e.target.value); setTopicId(""); } }}>
                {SUBJECTS.map((x) => (
                  <option key={x.key} value={x.key}>
                    {x.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-topic">Ünite</Label>
              <select id="q-topic" className={selectClass} value={topicId} onChange={(e) => setTopicId(e.target.value)}>
                <option value="">Ünite seçme</option>
                {topicOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-subtopic">Konu</Label>
              <select id="q-subtopic" className={selectClass} value={subtopicId} disabled={subOptions.length === 0} onChange={(e) => setSubtopicId(e.target.value)}>
                <option value="">{!topicId ? "Önce ünite seç" : subOptions.length ? "Konu seçme" : "Bu ünitede konu yok"}</option>
                {subOptions.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="max-w-sm space-y-1.5">
            <DifficultyPicker label="Zorluk derecesi (isteğe bağlı)" value={difficulty} onChange={setDifficulty} disabled={busy} />
          </div>
        </section>

        {!duzenle ? (
          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="font-semibold">Çözüm (isteğe bağlı)</h2>
            <p className="mb-3 mt-1 text-sm text-muted-foreground">Çözüm fotoğrafı ya da çözüm videosu yükleyebilir, YouTube linki ekleyebilir veya adım adım yazabilirsin. Boş bırakırsan soru çözümsüz paylaşılır.</p>
            <SolutionEditor steps={steps} onChange={setSteps} video={video} onVideoChange={setVideo} />
          </section>
        ) : null}

        {isAdmin ? (
          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="font-semibold">Çözüm videosu (isteğe bağlı)</h2>
            <p className="mb-3 mt-1 text-sm text-muted-foreground">Yalnızca yönetici ekleyebilir. Video soru sayfasında, giriş yapmayanlar dahil herkese açık oynar.</p>
            <QuestionVideoField draft={qVideo} onChange={setQVideo} current={existing.data?.video_url ?? null} progress={uploadPct} disabled={busy} allowRemove />
          </section>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? (uploadPct !== null ? `Video yükleniyor… %${uploadPct}` : "Kaydediliyor…") : duzenle ? "Kaydet ve yayınla" : "Paylaş"}
          </Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => requestSubmit("draft")}>
            Taslak olarak kaydet
          </Button>
        </div>
      </form>
    </div>
  );
}
