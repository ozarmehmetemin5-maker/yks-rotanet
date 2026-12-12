import { describe, expect, it } from "vitest";
import { derivative, extremaIn, fmt, integral, parseNum, parsePoly, polyBody, rootsIn, segment, totalArea } from "@/lib/atelier";

const poly = (text: string) => {
  const p = parsePoly(text);
  if (!p) throw new Error(`not parsed: ${text}`);
  return p;
};

describe("atelier typed equations", () => {
  it("reads polynomials of degree 1 to 5 as the student types them", () => {
    expect(poly("x^3 - 2x + 1")).toEqual([1, -2, 0, 1, 0, 0]);
    expect(poly("y = 0,5x⁴ - x²")).toEqual([0, 0, -1, 0, 0.5, 0]);
    expect(poly("f(x)=-x^5+3x")).toEqual([0, 3, 0, 0, 0, -1]);
    expect(poly("2x+3")).toEqual([3, 2, 0, 0, 0, 0]);
  });
  it("rejects text that is not a polynomial up to degree 5", () => {
    for (const bad of ["", "x^6", "sin(x)", "2x 3", "x^", "abc", "3+"]) expect(parsePoly(bad)).toBeNull();
  });
  it("writes equations without zero terms", () => {
    expect(polyBody(poly("x^3-3x^2+0x+4"))).toBe("x³ - 3x² + 4");
    expect(polyBody(poly("-0,5x^2+2"))).toBe("-0,5x² + 2");
    expect(fmt(-0)).toBe("0");
    expect(parseNum("2,5")).toBe(2.5);
    expect(parseNum("abc")).toBeNull();
  });
  it("finds roots, including a root where the curve touches the axis", () => {
    expect(rootsIn(poly("x^2-2x-3"))).toEqual([-1, 3]);
    expect(rootsIn(poly("x^4-5x^2+4"))).toEqual([-2, -1, 1, 2]);
    expect(rootsIn(poly("x^3-3x^2+4"))).toEqual([-1, 2]);
    expect(rootsIn(poly("x^2+1"))).toEqual([]);
  });
  it("finds the vertex of a parabola as its turning point", () => {
    expect(extremaIn(poly("x^2-2x-3"))).toEqual([{ x: 1, y: -4 }]);
  });
});

describe("atelier derivative and integral", () => {
  it("differentiates term by term", () => {
    expect(polyBody(derivative(poly("x^3-4x")))).toBe("3x² - 4");
  });
  it("computes signed and total area", () => {
    expect(integral(poly("x^2"), 0, 3)).toBeCloseTo(9, 9);
    expect(integral(poly("x^3-4x"), -2, 2)).toBeCloseTo(0, 9);
    expect(totalArea(poly("x^3-4x"), -2, 2)).toBeCloseTo(8, 3);
    expect(integral(poly("x^2"), 3, 0)).toBeCloseTo(-9, 9);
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
