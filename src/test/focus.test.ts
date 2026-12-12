import { describe, expect, it } from "vitest";
import { allSubjects, calculate, clockFull, compareYesterday, daySeconds, DEFAULT_SUBJECTS, goalPercent, isViolation, parseSettings, rankGroup, safeLink, subjectError, subjectSeconds, type GroupRow } from "@/lib/focus";

const session = (started_at: string, focused_seconds: number, subject_name: string, distraction_count = 0) => ({ started_at, focused_seconds, subject_name, distraction_count });
const member = (name: string, seconds: number, status: GroupRow["status"]): GroupRow => ({ user_id: name, display_name: name, today_seconds: seconds, status, subject_name: "" });

describe("subject stopwatches", () => {
  it("lists the ready subjects and the student's own without repeats", () => {
    expect(DEFAULT_SUBJECTS.map((s) => s.name)).toEqual(["TYT Matematik", "Türkçe", "Fizik", "Kimya", "Geometri"]);
    expect(allSubjects([{ name: "AYT Biyoloji", color: "6" }, { name: "fizik", color: "2" }]).map((s) => s.name)).toEqual(["TYT Matematik", "Türkçe", "Fizik", "Kimya", "Geometri", "AYT Biyoloji"]);
    expect(subjectError("  ", [])).toBeTruthy();
    expect(subjectError("KİMYA", [])).toBe("Bu ders zaten listede.");
    expect(subjectError("AYT Biyoloji", [])).toBeNull();
  });
  it("adds up each subject's time for the day in Turkish time", () => {
    const rows = [session("2026-12-12T07:00:00Z", 600, "Fizik"), session("2026-12-12T09:00:00Z", 300, "Fizik"), session("2026-12-12T10:00:00Z", 120, "Kimya"), session("2026-12-11T22:30:00Z", 60, "Kimya"), session("2026-12-11T10:00:00Z", 900, "Fizik")];
    expect([...subjectSeconds(rows, "2026-12-12")]).toEqual([["Fizik", 900], ["Kimya", 180]]);
    expect([daySeconds(rows, "2026-12-12"), daySeconds(rows, "2026-12-11")]).toEqual([1080, 900]);
  });
  it("shows the daily total as hours, minutes and seconds with the share of the goal", () => {
    expect([clockFull(0), clockFull(3725), clockFull(36000)]).toEqual(["00:00:00", "01:02:05", "10:00:00"]);
    expect([goalPercent(3600, 480), goalPercent(40000, 480), goalPercent(100, 0)]).toEqual([12, 100, 0]);
    expect([compareYesterday(3600, 2100), compareYesterday(600, 1800), compareYesterday(600, 0)]).toEqual(["Dünden 25 dk fazla", "Dünden 20 dk az", "Dün odak kaydın yok."]);
  });
});

describe("strict focus", () => {
  it("counts leaving as a violation only while running and without an allowed tool", () => {
    expect([isViolation(true, false), isViolation(true, true), isViolation(false, false)]).toEqual([true, false, false]);
  });
  it("accepts only https shortcuts", () => {
    expect(safeLink("ornek.com/ders")).toBe("https://ornek.com/ders");
    expect([safeLink("http://ornek.com"), safeLink("javascript:alert(1)"), safeLink("iki kelime"), safeLink("")]).toEqual([null, null, null, null]);
    expect(parseSettings({ subjects: [{ name: "Tarih", color: "3" }], links: [{ name: "Kötü", url: "javascript:alert(1)" }], tools: ["hesap"], note: "özet" })).toEqual({ subjects: [{ name: "Tarih", color: "3" }], links: [], tools: ["hesap"], note: "özet" });
    expect(parseSettings(null).tools).toEqual(["hesap", "sozluk", "ozet", "belge"]);
  });
  it("calculates with the four operations and brackets", () => {
    expect([calculate("2+3×4"), calculate("(2+3)×4"), calculate("7÷2"), calculate("−3+1,5"), calculate("0,1+0,2")]).toEqual([14, 20, 3.5, -1.5, 0.3]);
    expect([calculate("2+"), calculate("1÷0"), calculate("alert(1)"), calculate("")]).toEqual([null, null, null, null]);
  });
});

describe("live study group", () => {
  it("orders members by today's study time", () => {
    expect(rankGroup([member("Ece", 600, "break"), member("Ali", 5400, "studying"), member("Can", 600, "offline")]).map((r) => r.display_name)).toEqual(["Ali", "Can", "Ece"]);
  });
});
