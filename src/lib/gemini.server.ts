import { z } from "zod";

export type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } };
export type GeminiContent = { role: "user" | "model"; parts: GeminiPart[] };
export class GeminiError extends Error {
  constructor(public readonly status: number, public readonly reason: "missing_key" | "provider_http" | "provider_unavailable" = "provider_http") {
    super(`Gemini request failed (${status})`);
    this.name = "GeminiError";
  }
}

const chunkSchema = z.object({
  error: z.object({ code: z.number().optional() }).optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
  candidates: z.array(z.object({
    finishReason: z.string().optional(),
    content: z.object({ parts: z.array(z.object({ text: z.string().optional(), thought: z.boolean().optional() })) }).optional(),
  })).optional(),
});

/** Server-only Gemini stream; credentials travel in headers, never URLs or client responses. */
export async function* streamGemini(options: {
  instructions: string;
  contents: GeminiContent[];
  jsonSchema?: Record<string, unknown>;
  signal?: AbortSignal;
}): AsyncGenerator<string> {
  const key = process.env["GOOGLE_API_KEY"];
  if (!key) throw new GeminiError(503, "missing_key");
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:streamGenerateContent?alt=sse", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: options.instructions }] },
      contents: options.contents,
      ...(options.jsonSchema ? { generationConfig: { responseMimeType: "application/json", responseJsonSchema: options.jsonSchema } } : {}),
    }),
    ...(options.signal ? { signal: options.signal } : {}),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new GeminiError(response.status, response.status === 503 ? "provider_unavailable" : "provider_http");
  }
  if (!response.body) throw new GeminiError(502);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completed = false;
  const parse = (frame: string): string[] => {
    const data = frame.split("\n").filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
    if (!data || data === "[DONE]") return [];
    const chunk = chunkSchema.parse(JSON.parse(data));
    if (chunk.error) throw new GeminiError(chunk.error.code ?? 502);
    if (chunk.promptFeedback?.blockReason) throw new GeminiError(403);
    const candidate = chunk.candidates?.[0];
    if (candidate?.finishReason && candidate.finishReason !== "STOP") throw new GeminiError(502);
    return (candidate?.content?.parts ?? []).filter((part) => !part.thought && part.text).map((part) => part.text ?? "");
  };
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done }).replace(/\r\n/g, "\n");
      let boundary: number;
      while ((boundary = buffer.indexOf("\n\n")) !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        for (const text of parse(frame)) yield text;
      }
      if (done) {
        for (const text of parse(buffer)) yield text;
        completed = true;
        break;
      }
    }
  } finally {
    if (!completed) await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
