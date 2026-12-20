import { afterEach, describe, expect, it, vi } from "vitest";
const { clientMock, streamMock, insertMock } = vi.hoisted(() => ({ clientMock: vi.fn(), streamMock: vi.fn(), insertMock: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: clientMock }));
vi.mock("@/lib/gemini.server", async (original) => ({ ...await original<typeof import("@/lib/gemini.server")>(), streamGemini: streamMock }));
import { GeminiError } from "@/lib/gemini.server";
import { handleAssistantRequest } from "@/lib/assistant.server";
const ID = "2f1c5a0e-6f0b-4c1e-9a55-0f3c6f2f9d11";
function setup() {
  vi.stubEnv("SUPABASE_URL", "http://localhost"); vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test-public-key");
  insertMock.mockResolvedValue({ error: null });
  const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), limit: vi.fn().mockResolvedValue({ data: [{ role: "assistant", content: "Önceki yanıt" }, { role: "user", content: "Önceki soru" }], error: null }), maybeSingle: vi.fn().mockResolvedValue({ data: { id: ID, title: "Test sorusu", description: "2+2", subject: "matematik", exam_type: "TYT", difficulty: "easy", topic: null, images: [] }, error: null }), insert: insertMock };
  clientMock.mockReturnValue({ auth: { getClaims: vi.fn().mockResolvedValue({ data: { claims: { sub: ID } }, error: null }) }, from: vi.fn().mockReturnValue(query) });
}
const request = () => new Request("http://localhost/api/soru-asistani", { method: "POST", headers: { authorization: "Bearer test.session.token", "content-type": "application/json" }, body: JSON.stringify({ questionId: ID, message: "İlk adımı anlat" }) });
afterEach(() => { vi.clearAllMocks(); vi.unstubAllEnvs(); });
describe("question assistant Gemini integration", () => {
  it("keeps NDJSON, previous context and atomic exchange saving", async () => {
    setup(); streamMock.mockImplementation(async function* () { yield "1. adım: "; yield "Toplayalım."; });
    const response = await handleAssistantRequest(request()); const lines = (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
    expect(lines).toEqual([{ t: "d", v: "1. adım: " }, { t: "d", v: "Toplayalım." }, { t: "done" }]);
    expect(insertMock).toHaveBeenCalledTimes(1);
    expect(insertMock.mock.calls[0]![0].map((row: { role: string }) => row.role)).toEqual(["user", "assistant"]);
    expect(streamMock.mock.calls[0]![0].contents).toContainEqual({ role: "model", parts: [{ text: "Önceki yanıt" }] });
  });
  it("never saves a half exchange when Gemini returns nothing", async () => {
    setup(); streamMock.mockImplementation(async function* () {});
    const response = await handleAssistantRequest(request()); expect(await response.text()).toContain('"t":"e"');
    expect(insertMock).not.toHaveBeenCalled();
  });
  it("requires sign-in before using Gemini", async () => {
    const response = await handleAssistantRequest(new Request("http://localhost/api/soru-asistani"));
    expect(response.status).toBe(401); expect(streamMock).not.toHaveBeenCalled();
  });
  it("Adım adım çöz reports temporary Google failure without saving an empty exchange", async () => {
    setup(); streamMock.mockImplementation(async function* () { throw new GeminiError(503, "provider_unavailable"); });
    const response = await handleAssistantRequest(request());
    const lines = (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
    expect(lines).toEqual([{ t: "e", m: "Google Gemini şu an geçici olarak kullanılamıyor. Biraz sonra yeniden dene." }]);
    expect(insertMock).not.toHaveBeenCalled();
  });
  it("distinguishes missing configuration from Google downtime", async () => {
    setup(); streamMock.mockImplementation(async function* () { throw new GeminiError(503, "missing_key"); });
    const response = await handleAssistantRequest(request());
    expect(await response.text()).toContain("anahtarı sunucuda bulunamadı");
    expect(insertMock).not.toHaveBeenCalled();
  });

});
