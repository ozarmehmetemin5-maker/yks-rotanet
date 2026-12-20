import { describe, expect, it } from "vitest";
import { pomodoroRemaining, POMODORO_WORK, POMODORO_BREAK, type PomodoroTimer } from "@/lib/study";

const timer: PomodoroTimer = { session_id: "test", status: "running", phase: "work", duration_seconds: 1500, elapsed_seconds: 0, running_since: "2026-12-20T10:00:00Z", server_now: "2026-12-20T10:00:00Z" };
describe("Arena Pomodoro", () => {
  it("offers calm work and break intervals", () => {
    expect(POMODORO_WORK).toEqual([25, 50]);
    expect(POMODORO_BREAK).toEqual([5, 10]);
  });
  it("uses elapsed time rather than timer tick count after returning to the page", () => {
    expect(pomodoroRemaining(timer, Date.parse("2026-12-20T10:10:00Z"))).toBe(900);
  });
  it("does not count paused time", () => {
    expect(pomodoroRemaining({ ...timer, status: "paused", running_since: null, elapsed_seconds: 600 }, Date.parse("2026-12-20T11:00:00Z"))).toBe(900);
  });
  it("resumes only the remaining work", () => {
    expect(pomodoroRemaining({ ...timer, elapsed_seconds: 600, running_since: "2026-12-20T11:00:00Z" }, Date.parse("2026-12-20T11:05:00Z"))).toBe(600);
  });
  it("never credits overtime or shows a negative clock", () => {
    expect(pomodoroRemaining(timer, Date.parse("2026-12-20T12:00:00Z"))).toBe(0);
    expect(pomodoroRemaining({ ...timer, status: "done" }, 0)).toBe(0);
  });
  it("counts down breaks independently", () => {
    expect(pomodoroRemaining({ ...timer, phase: "break", duration_seconds: 300 }, Date.parse("2026-12-20T10:02:00Z"))).toBe(180);
  });
});