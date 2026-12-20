import { describe, expect, it } from "vitest";
import { sectionNets, targetGap, trackOf, type Trial } from "@/lib/trials";
import { rankGroup } from "@/lib/study";
import { isSubject, SUBJECTS } from "@/lib/constants";

const track = trackOf("ayt-fen");
const trial = (position: number, fizikWrong: number): Trial => ({ position, publisher: "", exam_date: null, duration_minutes: null, errors: { fizik: { Genel: [fizikWrong, 0] } } });

describe("trial tracker additions", () => {
  it("draws the net of one subject per trial, in trial order", () => {
    expect(sectionNets(track, [trial(2, 4), trial(1, 0)], "fizik")).toEqual([{ position: 1, net: 14 }, { position: 2, net: 9 }]);
  });
  it("compares the latest net with the target net", () => {
    expect(targetGap(track, [trial(1, 0), trial(2, 4)], 38)).toEqual({ net: 35, gap: 3, reached: false });
    expect(targetGap(track, [trial(1, 0)], 38)).toEqual({ net: 40, gap: 0, reached: true });
    expect(targetGap(track, [], 38)).toBeNull();
  });
});

describe("friend groups", () => {
  it("ranks members by this week's minutes", () => {
    const rows = [{ display_name: "Ece", week_minutes: 30 }, { display_name: "Ali", week_minutes: 90 }, { display_name: "Can", week_minutes: 30 }];
    expect(rankGroup(rows).map((r) => `${r.rank}.${r.display_name}`)).toEqual(["1.Ali", "2.Can", "3.Ece"]);
  });
});

describe("subjects", () => {
  it("includes the verbal subjects Türkçe, Edebiyat, Tarih, Coğrafya and Felsefe", () => {
    expect(SUBJECTS.map((s) => s.label)).toEqual(expect.arrayContaining(["Türkçe", "Edebiyat", "Tarih", "Coğrafya", "Felsefe"]));
    expect(isSubject("edebiyat")).toBe(true);
  });
});
