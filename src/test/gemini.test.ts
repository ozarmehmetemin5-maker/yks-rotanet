import { afterEach, describe, expect, it, vi } from "vitest";
import { GeminiError, streamGemini } from "@/lib/gemini.server";

const options = { instructions: "Türkçe açıkla", contents: [{ role: "user" as const, parts: [{ text: "2+2" }] }] };
const collect = async (input = options) => { let text = ""; for await (const part of streamGemini(input)) text += part; return text; };
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
function mockStream(frames: string[]) {
  vi.stubEnv("GOOGLE_API_KEY", "test-only-not-a-provider-key");
  const encoder = new TextEncoder();
  const fetchMock = vi.fn().mockResolvedValue(new Response(new ReadableStream({ start(c) { for (const frame of frames) c.enqueue(encoder.encode(frame)); c.close(); } })));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
describe("server-only Gemini adapter", () => {
  it("keeps instructions, chat roles and image input, and reads split streamed text without thought output", async () => {
    const fetchMock = mockStream(['data: {"candidates":[{"content":{"parts":[{"text":"private reasoning","thought":true},{"text":"4"}]}}]}\n', '\ndata: {"candidates":[{"finishReason":"STOP"}]}\n\n']);
    const contents = [...options.contents, { role: "model" as const, parts: [{ text: "Önceki cevap" }] }, { role: "user" as const, parts: [{ inlineData: { mimeType: "image/png", data: "aW1hZ2U=" } }] }];
    let answer = ""; for await (const text of streamGemini({ ...options, contents })) answer += text;
    expect(answer).toBe("4");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).not.toContain("key=");
    expect(JSON.parse(init.body)).toEqual({ systemInstruction: { parts: [{ text: options.instructions }] }, contents });
    expect(init.headers).toHaveProperty("x-goog-api-key");
  });
  it("preserves separate student and coach lists with a strict JSON schema", async () => {
    const text = JSON.stringify({ student: ["Konuyu tekrar et"], coach: ["Gelişimi takip et"] });
    const fetchMock = mockStream([`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })}\n\n`]);
    const schema = { type: "object", properties: { student: { type: "array", items: { type: "string" } }, coach: { type: "array", items: { type: "string" } } }, required: ["student", "coach"], additionalProperties: false };
    let answer = ""; for await (const part of streamGemini({ ...options, jsonSchema: schema })) answer += part;
    expect(JSON.parse(answer)).toEqual({ student: ["Konuyu tekrar et"], coach: ["Gelişimi takip et"] });
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).generationConfig).toEqual({ responseMimeType: "application/json", responseJsonSchema: schema });
  });
  it.each([402, 403, 429, 503])("keeps %s failures without returning the provider error body or retrying", async (status) => {
    vi.stubEnv("GOOGLE_API_KEY", "test-only-not-a-provider-key");
    const fetchMock = vi.fn().mockResolvedValue(new Response("provider details must not escape", { status })); vi.stubGlobal("fetch", fetchMock);
    await expect(collect()).rejects.toMatchObject({ status, message: `Gemini request failed (${status})` });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("fails safely without a key and never silently falls back", async () => {
    vi.stubEnv("GOOGLE_API_KEY", ""); const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await expect(collect()).rejects.toMatchObject({ status: 503, reason: "missing_key" }); expect(fetchMock).not.toHaveBeenCalled();
  });
  it("distinguishes Google unavailability from a missing local key", async () => {
    vi.stubEnv("GOOGLE_API_KEY", "test-only-not-a-provider-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("private provider diagnostics", { status: 503 })));
    await expect(collect()).rejects.toMatchObject({ status: 503, reason: "provider_unavailable" });
  });
  it("treats a safety refusal as an error instead of success", async () => {
    mockStream(['data: {"promptFeedback":{"blockReason":"SAFETY"}}\n\n']);
    await expect(collect()).rejects.toMatchObject({ status: 403 });
  });
  it("forwards explicit Stop cancellation", async () => {
    const fetchMock = mockStream([]); const abort = new AbortController();
    for await (const _ of streamGemini({ ...options, signal: abort.signal })) { /* consume */ }
    expect(fetchMock.mock.calls[0]![1].signal).toBe(abort.signal);
  });
});
