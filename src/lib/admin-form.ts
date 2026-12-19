import { z } from "zod";

/** Form-data helpers for admin server actions (all values validated with zod on the server). */
const blankToUndef = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : typeof v === "string" ? v.trim() : v);

export const f = {
  str: (max = 500) => z.preprocess(blankToUndef, z.string().max(max)),
  optStr: (max = 500) => z.preprocess(blankToUndef, z.string().max(max).optional()).transform((v) => v ?? null),
  text: (max = 50_000) => z.preprocess((v) => (typeof v === "string" ? v : ""), z.string().max(max)),
  bool: () => z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
  int: (min = 0, max = 1_000_000) => z.preprocess(blankToUndef, z.coerce.number().int().min(min).max(max)),
  optInt: (min = 0, max = 1_000_000) => z.preprocess(blankToUndef, z.coerce.number().int().min(min).max(max).optional()).transform((v) => v ?? null),
  money: () =>
    z.preprocess(blankToUndef, z.string().regex(/^\d{1,9}(\.\d{1,2})?$/, "Enter an amount like 120 or 120.50")),
  optMoney: () =>
    z.preprocess(blankToUndef, z.string().regex(/^\d{1,9}(\.\d{1,2})?$/, "Enter an amount like 120 or 120.50").optional()).transform((v) => v ?? null),
  /** Dates from <input type="date|datetime-local"> are interpreted as UTC (labelled as such in the UI). */
  optDate: () =>
    z
      .preprocess((v) => {
        const t = blankToUndef(v);
        return typeof t === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t) ? `${t}:00Z` : t;
      }, z.coerce.date().optional())
      .transform((v) => v ?? null),
  slug: () => z.preprocess(blankToUndef, z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes").optional()).transform((v) => v ?? null),
  /** An image URL: https, or a site-relative path (uploads / placeholders). */
  optImage: () =>
    z.preprocess(blankToUndef, z.string().max(1000).refine((u) => /^https:\/\/[^\s]+$/.test(u) || /^\/[\w./-]+$/.test(u), "Use an uploaded image or an https:// URL").optional()).transform((v) => v ?? null),
  /** A link: https URL or site-relative path. */
  optHref: () =>
    z.preprocess(blankToUndef, z.string().max(500).refine((u) => /^https:\/\/[^\s]+$/.test(u) || /^\/[^\s]*$/.test(u), "Use a path like /shop or an https:// URL").optional()).transform((v) => v ?? null),
  list: () => z.array(z.string().max(200)).default([]),
};

/** Converts FormData into a plain object; keys ending with [] become arrays. */
export function formObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [rawKey, value] of fd.entries()) {
    if (rawKey.startsWith("$ACTION")) continue;
    if (typeof value !== "string") continue;
    if (rawKey.endsWith("[]")) {
      const key = rawKey.slice(0, -2);
      ((out[key] ??= []) as string[]).push(value);
    } else out[rawKey] = value;
  }
  return out;
}

/** Splits comma/newline separated text into a trimmed unique list. */
export function splitList(value: string | null | undefined): string[] {
  return [...new Set((value ?? "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean))];
}

/** Formats a Date for a datetime-local input, in UTC. */
export function toUtcInput(d: Date | null | undefined): string {
  return d ? d.toISOString().slice(0, 16) : "";
}
