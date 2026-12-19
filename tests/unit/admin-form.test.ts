import { describe, expect, it } from "vitest";
import { z } from "zod";
import { f, formObject, splitList } from "@/lib/admin-form";

describe("admin form parsing", () => {
  it("collects [] keys into arrays and ignores action ids", () => {
    const fd = new FormData();
    fd.append("ids[]", "a");
    fd.append("ids[]", "b");
    fd.append("name", "x");
    fd.append("$ACTION_ID_123", "");
    expect(formObject(fd)).toEqual({ ids: ["a", "b"], name: "x" });
  });
  it("validates money and treats blank optional values as null", () => {
    expect(f.money().safeParse("12.5").success).toBe(true);
    expect(f.money().safeParse("-1").success).toBe(false);
    expect(f.money().safeParse("1.234").success).toBe(false);
    expect(f.optMoney().parse("")).toBeNull();
    expect(f.optInt().parse(" ")).toBeNull();
  });
  it("parses datetime-local values as UTC", () => {
    expect(f.optDate().parse("2026-12-24T18:30")?.toISOString()).toBe("2026-12-24T18:30:00.000Z");
  });
  it("only accepts safe image and link URLs", () => {
    expect(f.optImage().safeParse("https://res.cloudinary.com/x/y.jpg").success).toBe(true);
    expect(f.optImage().safeParse("javascript:alert(1)").success).toBe(false);
    expect(f.optHref().safeParse("/shop?x=1").success).toBe(true);
    expect(f.optHref().safeParse("http://insecure.example").success).toBe(false);
  });
  it("checkbox values become booleans", () => {
    const s = z.object({ a: f.bool(), b: f.bool() });
    expect(s.parse({ a: "on" })).toEqual({ a: true, b: false });
  });
  it("splits lists", () => expect(splitList("US, ca\nUS")).toEqual(["US", "ca"]));
});
