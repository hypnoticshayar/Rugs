import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { db } from "@/lib/db";
import { convertCents, formatMoney, toCents } from "@/lib/money";

export const CURRENCY_COOKIE = "ttr_currency";

export interface CurrencyContext {
  base: string;
  code: string;
  rate: number; // units of `code` per 1 base unit
  symbol: string;
  available: { code: string; symbol: string }[];
}

export const getStoreSettings = cache(async () => {
  const settings = await db.storeSettings.findUnique({ where: { id: "store" } });
  return settings ?? (await db.storeSettings.create({ data: { id: "store" } }));
});

export const getCurrencyContext = cache(async (): Promise<CurrencyContext> => {
  const settings = await getStoreSettings();
  const base = settings.baseCurrency;
  const rates = await db.currencyRate.findMany({ where: { enabled: true }, orderBy: { code: "asc" } });
  const available = [{ code: base, symbol: base }, ...rates.filter((r) => r.code !== base)].map((r) => ({
    code: r.code,
    symbol: r.symbol,
  }));
  const jar = await cookies();
  const wanted = jar.get(CURRENCY_COOKIE)?.value?.toUpperCase();
  const match = wanted && wanted !== base ? rates.find((r) => r.code === wanted) : null;
  return {
    base,
    code: match ? match.code : base,
    rate: match ? Number(match.rate.toString()) : 1,
    symbol: match ? match.symbol : base,
    available,
  };
});

/** Resolve a specific currency's rate (for checkout), falling back to base. */
export async function resolveRate(code: string | null | undefined): Promise<{ code: string; rate: number; base: string }> {
  const settings = await getStoreSettings();
  const base = settings.baseCurrency;
  if (!code || code === base) return { code: base, rate: 1, base };
  const row = await db.currencyRate.findUnique({ where: { code } });
  if (!row || !row.enabled) return { code: base, rate: 1, base };
  return { code: row.code, rate: Number(row.rate.toString()), base };
}

export function displayPrice(baseCents: number, ctx: Pick<CurrencyContext, "code" | "rate">): string {
  return formatMoney(convertCents(baseCents, ctx.rate), ctx.code);
}

export function displayDecimal(value: { toString(): string } | string | number, ctx: Pick<CurrencyContext, "code" | "rate">): string {
  return displayPrice(toCents(value), ctx);
}
