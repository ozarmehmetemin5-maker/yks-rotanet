import { describe, expect, it } from "vitest";
import { EXAMS, isExam } from "@/lib/constants";

describe("exam types", () => {
  it("offers Maarif next to TYT and AYT", () => {
    expect([...EXAMS]).toEqual(["TYT", "AYT", "Maarif"]);
    expect(isExam("Maarif")).toBe(true);
    expect(isExam("LGS")).toBe(false);
  });
});
