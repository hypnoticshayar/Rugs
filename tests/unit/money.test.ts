import { describe, expect, it } from "vitest";
import { allocate, convertCents, formatMoney, fromCents, percentOf, toCents } from "@/lib/money";

describe("money", () => {
  it("converts decimals to integer cents without float drift", () => {
    expect(toCents("19.99")).toBe(1999);
    expect(toCents("0.1")).toBe(10);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents("-5.5")).toBe(-550);
    expect(toCents("1.005")).toBe(101); // half-up on the third decimal
    expect(toCents(null)).toBe(0);
  });

  it("formats cents back to fixed decimals", () => {
    expect(fromCents(1999)).toBe("19.99");
    expect(fromCents(5)).toBe("0.05");
    expect(fromCents(-550)).toBe("-5.50");
  });

  it("allocates exactly, never losing or creating a cent", () => {
    const parts = allocate(100, [1, 1, 1]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100);
    expect(parts).toEqual([34, 33, 33]);
    expect(allocate(0, [5, 5])).toEqual([0, 0]);
    expect(allocate(10, [0, 0])).toEqual([0, 0]);
  });

  it("converts and rounds currency amounts", () => {
    expect(convertCents(10000, 84)).toBe(840000);
    expect(convertCents(999, 0.92)).toBe(919);
    expect(percentOf(1999, 15)).toBe(300);
  });

  it("formats money with the currency symbol", () => {
    expect(formatMoney(123456, "USD")).toBe("$1,234.56");
  });
});
