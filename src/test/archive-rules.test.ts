import { describe, expect, it } from "vitest";
import { parseArchive, archiveIds, availableIds } from "@/lib/archive-schema";
import { DIFFICULTIES, isDifficulty } from "@/lib/constants";

const a = "10000000-0000-4000-8000-000000000001";
const b = "10000000-0000-4000-8000-000000000002";
const backup = { format: "sorukampus-arsiv", version: 1, liked_question_ids: [a, a], saved_question_ids: [b], collections: [{ name: "Çalışma", question_ids: [a, b] }] };

describe("JSON list restore rules", () => {
  it("reads existing version-one backups without importing questions or profiles", () => {
    const parsed = parseArchive(JSON.stringify({ ...backup, questions: [{ title: "Not recreated" }], profile: { username: "not-imported" } }));
    expect(parsed).toMatchObject(backup);
    expect([parsed.study_sessions, parsed.focus_sessions, parsed.trial_exams]).toEqual([[], [], []]);
    expect(parsed).not.toHaveProperty("questions");
    expect(parsed).not.toHaveProperty("profile");
  });
  it("rejects malformed and unsupported backups", () => {
    for (const text of ["not json", "{}", JSON.stringify({ ...backup, version: 3 }), JSON.stringify({ ...backup, format: "other" }), JSON.stringify({ ...backup, saved_question_ids: ["invalid"] })]) {
      expect(() => parseArchive(text)).toThrow();
    }
  });
  it("reads version-two backups with study time, focus sessions and trials, and rejects invalid ones", () => {
    const study = { id: a, study_date: "2026-12-01", minutes: 45, source: "focus", note: "", focus_session_id: b };
    const focus = { id: b, mode: "countdown", target_minutes: 45, started_at: "2026-12-01T10:00:00+00:00", ended_at: "2026-12-01T10:50:00+00:00", elapsed_seconds: 3000, focused_seconds: 2700, distraction_count: 2, events: [] };
    const trial = { track: "ayt-fen", position: 20, publisher: "Yayın", exam_date: null, duration_minutes: 50, errors: { fizik: { Optik: [2, 1] } } };
    const parsed = parseArchive(JSON.stringify({ ...backup, version: 2, study_sessions: [study], focus_sessions: [focus], trial_exams: [trial] }));
    expect([parsed.study_sessions.length, parsed.focus_sessions.length, parsed.trial_exams.length]).toEqual([1, 1, 1]);
    const bad = [{ study_sessions: [{ ...study, minutes: 721 }] }, { focus_sessions: [{ ...focus, focused_seconds: 3001 }] }, { trial_exams: [{ ...trial, position: 21 }] }];
    for (const part of bad) expect(() => parseArchive(JSON.stringify({ ...backup, version: 2, ...part }))).toThrow();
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
  it("accepts five difficulty levels while retaining legacy values", () => {
    for (const value of ["easy", "slightly_easy", "medium", "slightly_hard", "hard"]) expect(isDifficulty(value)).toBe(true);
    for (const value of ["", null, undefined, "extreme"]) expect(isDifficulty(value)).toBe(false);
  });
  it("covers exactly one through five stars and preserves old levels", () => {
    expect(DIFFICULTIES.map((d) => d.stars)).toEqual([1, 2, 3, 4, 5]);
    expect(DIFFICULTIES.filter((d) => ["easy", "medium", "hard"].includes(d.key)).map((d) => d.stars)).toEqual([1, 3, 5]);
  });
});