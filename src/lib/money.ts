/**
 * Money helpers. All financial arithmetic happens in integer minor units ("cents")
 * so results are deterministic; Decimal/strings only appear at the DB boundary.
 * Supported currencies all use 2 decimal places.
 */

type DecimalLike = { toString(): string } | string | number | null | undefined;

export function toCents(value: DecimalLike): number {
  if (value === null || value === undefined) return 0;
  const str = typeof value === "number" ? value.toFixed(2) : value.toString().trim();
  if (str === "") return 0;
  const negative = str.startsWith("-");
  const [intPart, fracPart = ""] = str.replace(/^[-+]/, "").split(".");
  const frac = (fracPart + "00").slice(0, 3);
  let cents = Number(intPart || "0") * 100 + Number(frac.slice(0, 2));
  if (Number(frac[2]) >= 5) cents += 1; // round half up on 3rd decimal
  return negative ? -cents : cents;
}

export function fromCents(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const str = `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return negative ? `-${str}` : str;
}

/** Convert base-currency cents into another currency using rate (units per 1 base). */
export function convertCents(cents: number, rate: number): number {
  return Math.round(cents * rate);
}

export function percentOf(cents: number, percent: number): number {
  return Math.round((cents * percent) / 100);
}

export function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

/** Split `amount` across `weights` proportionally; remainders go to the largest weights first. */
export function allocate(amount: number, weights: number[]): number[] {
  const total = sum(weights);
  if (total <= 0 || amount <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (amount * w) / total);
  const floored = raw.map(Math.floor);
  let remainder = amount - sum(floored);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (remainder <= 0) break;
    floored[i] += 1;
    remainder -= 1;
  }
  return floored;
}

export function formatMoney(cents: number, currency: string, locale = "en-US"): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(cents / 100);
  } catch {
    return `${currency} ${fromCents(cents)}`;
  }
}

/** Format a Decimal/string amount stored in the DB. */
export function formatAmount(value: DecimalLike, currency: string): string {
  return formatMoney(toCents(value), currency);
}
