import { describe, expect, it } from "vitest";
import { parseArchive, archiveIds, availableIds } from "@/lib/archive-schema";
import { isDifficulty } from "@/lib/constants";

const a = "10000000-0000-4000-8000-000000000001";
const b = "10000000-0000-4000-8000-000000000002";
const backup = { format: "sorukampus-arsiv", version: 1, liked_question_ids: [a, a], saved_question_ids: [b], collections: [{ name: "Çalışma", question_ids: [a, b] }] };

describe("JSON list restore rules", () => {
  it("reads existing version-one backups without importing questions or profiles", () => {
    const parsed = parseArchive(JSON.stringify({ ...backup, questions: [{ title: "Not recreated" }], profile: { username: "not-imported" } }));
    expect(parsed).toEqual(backup);
    expect(parsed).not.toHaveProperty("questions");
    expect(parsed).not.toHaveProperty("profile");
  });
  it("rejects malformed and unsupported backups", () => {
    for (const text of ["not json", "{}", JSON.stringify({ ...backup, version: 2 }), JSON.stringify({ ...backup, format: "other" }), JSON.stringify({ ...backup, saved_question_ids: ["invalid"] })]) {
      expect(() => parseArchive(text)).toThrow();
    }
  });
  it("deduplicates references across lists and collections", () => {
    expect(archiveIds(parseArchive(JSON.stringify(backup)))).toEqual([a, b]);
  });
  it("skips missing or inaccessible questions and duplicate links", () => {
    expect(availableIds([a, b, a], new Set([a]))).toEqual([a]);
    expect(availableIds([a], new Set())).toEqual([]);
  });
});

describe("question difficulty", () => {
  it("accepts only the three supported difficulty values", () => {
    for (const value of ["easy", "medium", "hard"]) expect(isDifficulty(value)).toBe(true);
    for (const value of ["", null, undefined, "extreme"]) expect(isDifficulty(value)).toBe(false);
  });
});