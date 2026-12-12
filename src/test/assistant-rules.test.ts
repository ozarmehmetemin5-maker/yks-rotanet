import { describe, expect, it } from "vitest";
import { ASSISTANT_HISTORY_LIMIT, assistantRequestSchema, MAX_ASSISTANT_MESSAGE, parseStreamLine, recentHistory } from "@/lib/assistant";

const QUESTION = "2f1c5a0e-6f0b-4c1e-9a55-0f3c6f2f9d11";

describe("question assistant rules", () => {
  it("rejects empty and over-long messages", () => {
    expect(assistantRequestSchema.safeParse({ questionId: QUESTION, message: "   " }).success).toBe(false);
    expect(assistantRequestSchema.safeParse({ questionId: QUESTION, message: "a".repeat(MAX_ASSISTANT_MESSAGE + 1) }).success).toBe(false);
    expect(assistantRequestSchema.safeParse({ questionId: "soru", message: "Merhaba" }).success).toBe(false);
    expect(assistantRequestSchema.safeParse({ questionId: QUESTION, message: "3. adımı açıklar mısın?" }).success).toBe(true);
  });

  it("sends only the newest messages and never opens with an assistant reply", () => {
    const chat = Array.from({ length: ASSISTANT_HISTORY_LIMIT + 5 }, (_, i) => ({ role: i % 2 === 0 ? ("user" as const) : ("assistant" as const), content: `m${i}` }));
    const kept = recentHistory(chat);
    expect(kept.length).toBeLessThanOrEqual(ASSISTANT_HISTORY_LIMIT);
    expect(kept[0]?.role).toBe("user");
    expect(kept.at(-1)?.content).toBe(`m${ASSISTANT_HISTORY_LIMIT + 4}`);
  });

  it("reads reply pieces and failures from the stream and ignores anything else", () => {
    expect(parseStreamLine('{"t":"d","v":"1. adım"}')).toEqual({ t: "d", v: "1. adım" });
    expect(parseStreamLine('{"t":"e","m":"Tekrar dene"}')).toEqual({ t: "e", m: "Tekrar dene" });
    expect(parseStreamLine('{"t":"done"}')).toEqual({ t: "done" });
    expect(parseStreamLine("bozuk")).toBeNull();
    expect(parseStreamLine('{"t":"d","v":5}')).toBeNull();
  });
});
