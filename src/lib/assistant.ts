import { z } from "zod";

/** Longest message a student may send to the question assistant. */
export const MAX_ASSISTANT_MESSAGE = 2000;
/** How many earlier messages are sent back to the model with each new one. */
export const ASSISTANT_HISTORY_LIMIT = 24;
/** Question images shown to the model. */
export const ASSISTANT_IMAGE_LIMIT = 3;

export const STARTER_MESSAGE = "Bu soruyu adım adım çözer misin?";

export type AssistantRole = "user" | "assistant";
export type AssistantMessage = { id: string; role: AssistantRole; content: string; created_at: string };

export const assistantRequestSchema = z.object({
  questionId: z.string().uuid(),
  message: z.string().trim().min(1).max(MAX_ASSISTANT_MESSAGE),
});

/** Keeps the newest messages and never starts the kept window with an assistant reply. */
export function recentHistory<T extends { role: AssistantRole }>(messages: T[], limit = ASSISTANT_HISTORY_LIMIT): T[] {
  const kept = messages.slice(-limit);
  while (kept[0]?.role === "assistant") kept.shift();
  return kept;
}

/** One line of the reply stream: a piece of text, the end, or a failure the student can read. */
export type AssistantStreamLine = { t: "d"; v: string } | { t: "done" } | { t: "e"; m: string };

export function parseStreamLine(line: string): AssistantStreamLine | null {
  if (!line.trim()) return null;
  try {
    const value: unknown = JSON.parse(line);
    if (!value || typeof value !== "object") return null;
    const rec = value as Record<string, unknown>;
    if (rec["t"] === "d" && typeof rec["v"] === "string") return { t: "d", v: rec["v"] };
    if (rec["t"] === "e" && typeof rec["m"] === "string") return { t: "e", m: rec["m"] };
    if (rec["t"] === "done") return { t: "done" };
    return null;
  } catch {
    return null;
  }
}
