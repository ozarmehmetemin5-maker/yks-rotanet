import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { GeminiError, streamGemini, type GeminiContent } from "./gemini.server";
import type { Database } from "@/integrations/supabase/types";
import { ASSISTANT_HISTORY_LIMIT, ASSISTANT_IMAGE_LIMIT, assistantRequestSchema, recentHistory, type AssistantRole, type AssistantStreamLine } from "./assistant";

const BUCKET = "soru-gorselleri";
const SUBJECTS: Record<string, string> = { matematik: "Matematik", geometri: "Geometri", fizik: "Fizik", kimya: "Kimya", biyoloji: "Biyoloji" };
const DIFFICULTY: Record<string, string> = { easy: "1/5 yıldız · Kolay", slightly_easy: "2/5 yıldız · Kolay–Orta", medium: "3/5 yıldız · Orta", slightly_hard: "4/5 yıldız · Orta–Zor", hard: "5/5 yıldız · Zor" };

const INSTRUCTIONS = `Sen Rotanet'in soru asistanısın: YKS'ye (TYT/AYT) hazırlanan lise öğrencilerine özel ders veren sabırlı bir öğretmensin.
- Yalnızca Türkçe yaz, sade ve samimi bir dil kullan.
- Soruyu çözerken numaralı adımlarla ilerle ("1. adım", "2. adım" …); her adımda ne yaptığını ve nedenini kısaca açıkla, en sonda cevabı net olarak belirt.
- Öğrenci bir adımı sorarsa yalnızca o adımı daha basit anlat, gerekirse küçük bir örnek ver.
- Formülleri LaTeX ile yaz: satır içi için $...$, ayrı satır için $$...$$.
- Soru görselini dikkatle oku. Görsel okunmuyorsa ya da bilgi eksikse tahmin yürütme; neyin eksik olduğunu söyle.
- Yalnızca bu soru ve ilgili ders konuları hakkında konuş; başka isteklere kibarca bu sorunun asistanı olduğunu söyle.`;

function fail(status: number, message: string): Response {
  return Response.json({ error: message }, { status });
}

export function userClient(token: string): SupabaseClient<Database> | null {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      headers: { Authorization: `Bearer ${token}` },
      // Opaque sb_ keys are not JWTs: they travel as apikey, never as the bearer.
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

async function toDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type || "image/jpeg"};base64,${btoa(binary)}`;
}

function failureText(error: unknown): string {
  if (error instanceof GeminiError && error.reason === "missing_key") return "Gemini anahtarı sunucuda bulunamadı. Site yöneticisi anahtar ayarını kontrol edip siteyi yeniden yayınlamalı.";
  if (error instanceof GeminiError && error.status === 503) return "Google Gemini şu an geçici olarak kullanılamıyor. Biraz sonra yeniden dene.";
  if (error instanceof GeminiError && error.status === 401) return "Gemini anahtarı doğrulanamadı. Site yöneticisi Google AI Studio anahtarını kontrol etmeli.";
  if (error instanceof GeminiError && error.status === 402) return "Yapay zeka asistanının kullanım hakkı doldu. Lütfen daha sonra tekrar dene.";
  if (error instanceof GeminiError && error.status === 403) return "Gemini erişimi reddedildi. Lütfen anahtar izinlerini kontrol et.";
  if (error instanceof GeminiError && error.status === 429) return "Asistan şu an çok yoğun. Biraz sonra tekrar dene.";
  return "Asistan şu an yanıt veremedi. Lütfen tekrar dene.";
}

/** Answers one student message about one question, as the signed-in student, and saves both sides of the exchange. */
export async function handleAssistantRequest(request: Request): Promise<Response> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (token.split(".").length !== 3) return fail(401, "Asistanı kullanmak için giriş yapmalısın.");
  const supabase = userClient(token);
  if (!supabase) return fail(500, "Asistan şu an kullanılamıyor.");
  const claims = await supabase.auth.getClaims(token);
  const userId = claims.data?.claims.sub;
  if (claims.error || !userId) return fail(401, "Oturumun sona ermiş. Lütfen yeniden giriş yap.");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "Mesaj okunamadı.");
  }
  const parsed = assistantRequestSchema.safeParse(body);
  if (!parsed.success) return fail(400, "Mesaj boş ya da çok uzun.");
  const { questionId, message } = parsed.data;

  // Runs under the student's own permissions, so a hidden or deleted question is simply not found.
  const question = await supabase
    .from("questions")
    .select("id,title,description,exam_type,subject,difficulty,topic:topics!questions_topic_id_fkey(name),images:question_images!question_images_question_id_fkey(path,position)")
    .eq("id", questionId)
    .maybeSingle();
  if (question.error) return fail(500, "Soru yüklenemedi.");
  if (!question.data) return fail(404, "Soru bulunamadı.");
  const q = question.data;

  const history = await supabase
    .from("ai_chat_messages")
    .select("role,content")
    .eq("question_id", questionId)
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(ASSISTANT_HISTORY_LIMIT);
  if (history.error) return fail(500, "Sohbet geçmişi yüklenemedi.");
  const earlier = recentHistory(history.data.reverse().map((m) => ({ role: m.role as AssistantRole, content: m.content })));

  const paths = [...q.images].sort((a, b) => a.position - b.position).slice(0, ASSISTANT_IMAGE_LIMIT);
  const images: string[] = [];
  for (const image of paths) {
    const file = await supabase.storage.from(BUCKET).download(image.path);
    if (file.data) images.push(await toDataUrl(file.data));
  }

  const details = [
    `Sınav: ${q.exam_type}`,
    `Ders: ${SUBJECTS[q.subject] ?? q.subject}`,
    q.topic ? `Konu: ${q.topic.name}` : null,
    q.difficulty ? `Zorluk: ${DIFFICULTY[q.difficulty] ?? q.difficulty}` : null,
    `Başlık: ${q.title}`,
    q.description ? `Açıklama: ${q.description}` : null,
    images.length ? "Soru görselleri ektedir." : "Soru görseli yüklenemedi; yalnızca metne göre yardımcı ol.",
  ].filter((line): line is string => line !== null);

  const input: GeminiContent[] = [
    {
      role: "user",
      parts: [{ text: `Üzerinde çalıştığımız soru:\n${details.join("\n")}` }, ...images.map((image) => {
        const comma = image.indexOf(",");
        return { inlineData: { mimeType: image.slice(5, image.indexOf(";")), data: image.slice(comma + 1) } };
      })],
    },
    ...earlier.map((m) => ({ role: m.role === "assistant" ? "model" as const : "user" as const, parts: [{ text: m.content }] })),
    { role: "user", parts: [{ text: message }] },
  ];

  const askedAt = new Date().toISOString();
  const abort = new AbortController();
  const encoder = new TextEncoder();
  let answer = "";
  let saved = false;
  const save = async () => {
    if (saved || !answer.trim()) return;
    saved = true;
    const { error } = await supabase.from("ai_chat_messages").insert([
      { user_id: userId, question_id: questionId, role: "user", content: message, created_at: askedAt },
      { user_id: userId, question_id: questionId, role: "assistant", content: answer.slice(0, 20000), created_at: new Date().toISOString() },
    ]);
    if (error) console.error("[assistant] saving the exchange failed:", error.message);
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (line: AssistantStreamLine) => controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      try {
        const events = streamGemini({ instructions: INSTRUCTIONS, contents: input, signal: abort.signal });
        for await (const event of events) {
          answer += event;
          send({ t: "d", v: event });
        }
        if (!answer.trim()) throw new Error("empty answer");
        await save();
        send({ t: "done" });
      } catch (error) {
        if (abort.signal.aborted) return;
        console.error("[assistant] reply failed:", error instanceof GeminiError ? { status: error.status, reason: error.reason } : "request failed");
        await save();
        try {
          send({ t: "e", m: failureText(error) });
        } catch {
          // The reader is already gone.
        }
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed by a cancelled reader.
        }
      }
    },
    // The student pressed Stop: end the model call and keep what was written so far.
    async cancel() {
      abort.abort();
      await save();
    },
  });

  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
