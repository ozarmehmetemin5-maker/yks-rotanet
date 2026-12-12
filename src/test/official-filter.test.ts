import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ eq: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/lib/storage", () => ({ signPaths: async () => new Map() }));
import { fetchQuestions } from "@/lib/data";

beforeEach(() => {
  vi.clearAllMocks();
  const query = { select: vi.fn(), eq: mocks.eq, order: vi.fn(), range: vi.fn() };
  query.select.mockReturnValue(query); mocks.eq.mockReturnValue(query); query.order.mockReturnValue(query);
  query.range.mockResolvedValue({ data: [], error: null, count: 0 }); mocks.from.mockReturnValue(query);
});
describe("official-only question filter", () => {
  it.each(["easy", "slightly_easy", "medium", "slightly_hard", "hard"])("filters exactly the selected star level: %s", async (difficulty) => {
    await fetchQuestions({ difficulty });
    expect(mocks.eq).toHaveBeenCalledWith("difficulty", difficulty);
  });
  it("combines official filtering with existing exam, subject, topic and difficulty filters", async () => {
    await fetchQuestions({ officialOnly: true, exam: "TYT", subject: "matematik", topicId: "topic", difficulty: "medium" });
    for (const pair of [["is_official", true], ["exam_type", "TYT"], ["subject", "matematik"], ["topic_id", "topic"], ["difficulty", "medium"]]) expect(mocks.eq).toHaveBeenCalledWith(...pair);
  });
  it("keeps ordinary questions visible when the official filter is off", async () => {
    await fetchQuestions({});
    expect(mocks.eq).not.toHaveBeenCalledWith("is_official", true);
  });
});