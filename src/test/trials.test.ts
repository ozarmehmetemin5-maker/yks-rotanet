import { describe, expect, it } from "vitest";
import { analysisBrief, averages, netOf, parseMarks, progress, questionCount, topTopics, trackOf, trialTotals, trialsCsv, type Trial } from "@/lib/trials";

const aytFen = trackOf("ayt-fen");
const trial = (position: number, minutes: number | null, errors: Trial["errors"]): Trial => ({ position, publisher: "Yayın", exam_date: null, duration_minutes: minutes, errors });

describe("trial exam rules", () => {
  it("AYT Fen has Fizik 14, Kimya 13, Biyoloji 13 and 40 in total", () => {
    expect(aytFen.sections.map((x) => [x.label, x.questions])).toEqual([["Fizik", 14], ["Kimya", 13], ["Biyoloji", 13]]);
    expect(questionCount(aytFen)).toBe(40);
  });

  it("net is question count minus wrong times 1.25 minus blank", () => {
    expect(netOf(40, 4, 2)).toBe(33);
    expect(netOf(14, 2, 1)).toBe(10.5);
  });

  it("adds wrong, blank, errors and net per section and in total", () => {
    const t = trialTotals(aytFen, { fizik: { Optik: [2, 1] }, kimya: { Gazlar: [1, 0], Genel: [1, 1] } });
    expect(t.sections.map((x) => [x.wrong, x.blank, x.net])).toEqual([[2, 1, 10.5], [2, 1, 9.5], [0, 0, 13]]);
    expect([t.wrong, t.blank, t.errors, t.net]).toEqual([4, 2, 6, 33]);
  });

  it("averages trials and reports the change of the last one", () => {
    const trials = [trial(1, 50, { fizik: { Optik: [4, 0] } }), trial(2, 44, { fizik: { Optik: [2, 2] } })];
    const a = averages(aytFen, trials);
    expect([a.count, a.wrong, a.blank, a.net, a.minutes]).toEqual([2, 3, 1, 35.25, 47]);
    const p = progress(aytFen, trials);
    expect([p?.lastNet, p?.netChange, p?.minutesChange]).toEqual([35.5, 0.5, -6]);
  });

  it("ranks the topics with the most wrong and blank answers", () => {
    const top = topTopics(aytFen, [trial(1, null, { fizik: { Optik: [1, 0], Hareket: [2, 2] } }), trial(2, null, { fizik: { Optik: [1, 1] } })]);
    expect(top.map((x) => [x.topic, x.wrong, x.blank])).toEqual([["Hareket", 2, 2], ["Optik", 2, 1]]);
  });

  it("ignores broken stored marks and has nothing to analyse without trials", () => {
    expect(parseMarks({ fizik: { Optik: [2, "x"], Boş: [0, 0] }, kimya: 3 })).toEqual({ fizik: { Optik: [2, 0] } });
    expect(analysisBrief(aytFen, [])).toBeNull();
  });

  it("exports fifteen rows and an average row for Excel", () => {
    const lines = trialsCsv(aytFen, [trial(1, 45, { fizik: { Optik: [4, 2] } })]).split("\r\n");
    expect(lines).toHaveLength(17);
    expect(lines[1]).toBe("1;Yayın;;45;4;2;7;0;0;13;0;0;13;4;2;6;33");
  });
});
