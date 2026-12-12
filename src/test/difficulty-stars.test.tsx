import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DifficultyPicker } from "@/components/difficulty-stars";

afterEach(cleanup);
describe("five-star selection", () => {
  it.each([
    ["1 yıldız · Kolay", "easy"],
    ["2 yıldız · Kolay–Orta", "slightly_easy"],
    ["3 yıldız · Orta", "medium"],
    ["4 yıldız · Orta–Zor", "slightly_hard"],
    ["5 yıldız · Zor", "hard"],
  ])("selects %s", (name, value) => {
    const onChange = vi.fn();
    render(<DifficultyPicker label="Zorluk" value="" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(value);
  });
  it("allows clearing an optional difficulty", () => {
    const onChange = vi.fn();
    render(<DifficultyPicker label="Zorluk" value="medium" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Belirtilmedi" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("");
  });
});