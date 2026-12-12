import { beforeEach, describe, expect, it } from "vitest";
import { saveRememberChoice, shouldDropSession } from "@/lib/remember";

describe("Beni Hatırla", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  it("keeps a remembered session after the browser is reopened", () => {
    saveRememberChoice(true);
    sessionStorage.clear(); // a reopened browser starts without the tab mark
    expect(shouldDropSession()).toBe(false);
  });
  it("keeps an unremembered session while the same tab is reloaded", () => {
    saveRememberChoice(false);
    expect(shouldDropSession()).toBe(false);
  });
  it("closes an unremembered session once the browser is reopened, and only once", () => {
    saveRememberChoice(false);
    sessionStorage.clear();
    expect(shouldDropSession()).toBe(true);
    expect(shouldDropSession()).toBe(false);
  });
});
