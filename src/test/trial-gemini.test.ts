import { afterEach, describe, expect, it, vi } from "vitest";
const { userClientMock, streamMock } = vi.hoisted(() => ({ userClientMock: vi.fn(), streamMock: vi.fn() }));
vi.mock("@/lib/assistant.server", () => ({ userClient: userClientMock }));
vi.mock("@/lib/gemini.server", async (original) => ({ ...await original<typeof import("@/lib/gemini.server")>(), streamGemini: streamMock }));
import { handleTrialAnalysis } from "@/lib/trial-analysis.server";
import { GeminiError } from "@/lib/gemini.server";
const STUDENT = "2f1c5a0e-6f0b-4c1e-9a55-0f3c6f2f9d11";
const request = () => new Request("http://localhost/api/deneme-analizi", { method: "POST", headers: { authorization: "Bearer test.session.token", "content-type": "application/json" }, body: JSON.stringify({ track: "ayt-fen", studentId: STUDENT, position: 1 }) });
function setup() {
  const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockResolvedValue({ data: [{ position: 1, publisher: "Test", exam_date: null, duration_minutes: 40, errors: { fizik: { Optik: [2, 1] } } }], error: null }), gte: vi.fn().mockResolvedValue({ data: [{ study_date: "2026-12-20", minutes: 25 }], error: null }) };
  userClientMock.mockReturnValue({ auth: { getClaims: vi.fn().mockResolvedValue({ data: { claims: { sub: STUDENT } }, error: null }) }, from: vi.fn().mockReturnValue(query) });
  return query;
}
afterEach(() => vi.clearAllMocks());
describe("trial analysis Gemini integration", () => {
  it("keeps caller-scoped reads and returns separate validated tactics", async () => {
    const query = setup(); const result = { student: ["Optik çalış."], coach: ["Optik gelişimini izle."] };
    streamMock.mockImplementation(async function* () { yield JSON.stringify(result); });
    const response = await handleTrialAnalysis(request());
    expect(response.status).toBe(200); expect(await response.json()).toEqual(result);
    expect(query.eq).toHaveBeenCalledWith("user_id", STUDENT);
    expect(streamMock.mock.calls[0]![0].instructions).toContain('"coach"');
    expect(streamMock.mock.calls[0]![0].jsonSchema.required).toEqual(["student", "coach"]);
  });
  it("does not call Gemini for signed-out visitors", async () => {
    const response = await handleTrialAnalysis(new Request("http://localhost/api/deneme-analizi", { method: "POST" }));
    expect(response.status).toBe(401); expect(streamMock).not.toHaveBeenCalled();
  });
  it.each([402, 403, 429, 503])("keeps safe %s recovery", async (status) => {
    setup(); streamMock.mockImplementation(async function* () { throw new GeminiError(status); });
    const response = await handleTrialAnalysis(request()); expect(response.status).toBe(status);
    expect(await response.json()).toHaveProperty("error");
  });
  it("shows a setup remedy for a missing key, not a busy-provider message", async () => {
    setup(); streamMock.mockImplementation(async function* () { throw new GeminiError(503, "missing_key"); });
    const response = await handleTrialAnalysis(request());
    expect(response.status).toBe(503);
    expect((await response.json()).error).toContain("anahtarı sunucuda bulunamadı");
  });

});
