import { describe, expect, it } from "vitest";
import { angleAt, circlePoints, fmt, parabola, polyText, segment } from "@/lib/atelier";

describe("atelier parabola", () => {
  it("finds vertex, discriminant and two roots", () => {
    const p = parabola(1, -2, -3);
    expect(p.vertex).toEqual({ x: 1, y: -4 });
    expect(p.disc).toBe(16);
    expect(p.roots).toEqual([-1, 3]);
    expect(p.opensUp).toBe(true);
  });
  it("has one root when the discriminant is zero and none when negative", () => {
    expect(parabola(1, 2, 1).roots).toEqual([-1]);
    expect(parabola(-1, 0, -1).roots).toEqual([]);
    expect(parabola(-1, 0, -1).opensUp).toBe(false);
  });
  it("treats a = 0 as a line", () => {
    const p = parabola(0, 2, -4);
    expect(p.isParabola).toBe(false);
    expect(p.roots).toEqual([2]);
  });
  it("writes equations without zero terms", () => {
    expect(polyText([[1, "x²"], [-3, "x"], [0, ""]])).toBe("y = x² - 3x");
    expect(polyText([[-0.5, "x²"], [0, "x"], [2, ""]])).toBe("y = -0,5x² + 2");
    expect(fmt(-0)).toBe("0");
  });
});

describe("atelier line", () => {
  it("computes distance, midpoint, slope and equation", () => {
    const s = segment({ x: -2, y: 1 }, { x: 4, y: 4 });
    expect(s.squared).toBe(45);
    expect(s.midpoint).toEqual({ x: 1, y: 2.5 });
    expect(s.slope).toBe(0.5);
    expect(s.equation).toBe("y = 0,5x + 2");
    expect(s.xIntercept).toBe(-4);
    expect(segment({ x: 0, y: 0 }, { x: 3, y: 4 }).distance).toBe(5);
  });
  it("reports vertical lines and coincident points", () => {
    const v = segment({ x: 3, y: -1 }, { x: 3, y: 5 });
    expect(v.slope).toBeNull();
    expect(v.equation).toBe("x = 3");
    expect(segment({ x: 1, y: 1 }, { x: 1, y: 1 }).same).toBe(true);
  });
});

describe("atelier circle", () => {
  it("keeps the inscribed angle at half the central angle wherever P is", () => {
    for (const central of [40, 100, 180]) {
      for (const t of [0, 0.3, 1]) {
        const { a, b, p } = circlePoints(central, t);
        expect(angleAt(p, a, b)).toBeCloseTo(central / 2, 6);
        expect(angleAt({ x: 0, y: 0 }, a, b)).toBeCloseTo(central, 6);
      }
    }
  });
});
