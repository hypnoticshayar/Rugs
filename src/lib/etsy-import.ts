/**
 * Maps rows of Etsy's "Download listings" CSV (Shop Manager → Settings → Options →
 * Download Data) to draft products. Pure; the server action does the writes.
 */
export interface EtsyDraft {
  title: string;
  description: string;
  priceBase: string; // decimal string in base currency
  quantity: number;
  tags: string[];
  material: string | null;
  sku: string | null;
  images: string[];
  variationNote: string | null;
}

export type EtsyRowResult = { ok: true; draft: EtsyDraft } | { ok: false; row: number; error: string };

const splitTags = (v: string) => v.split(",").map((t) => t.trim()).filter(Boolean);

export function mapEtsyRows(records: Record<string, string>[], baseCurrency: string, rates: Record<string, number>): EtsyRowResult[] {
  return records.map((r, idx) => {
    const row = idx + 2; // header is row 1
    const title = (r.TITLE ?? "").slice(0, 200);
    if (!title) return { ok: false, row, error: "Missing TITLE" };
    const price = Number((r.PRICE ?? "").replace(/[^0-9.]/g, ""));
    if (!Number.isFinite(price) || price <= 0) return { ok: false, row, error: `Invalid PRICE for “${title}”` };
    const currency = (r.CURRENCY_CODE || baseCurrency).toUpperCase();
    let base = price;
    if (currency !== baseCurrency) {
      const rate = rates[currency];
      if (!rate) return { ok: false, row, error: `No exchange rate for ${currency} (add it in Settings → Currencies)` };
      base = price / rate;
    }
    const images = Array.from({ length: 10 }, (_, i) => r[`IMAGE${i + 1}`])
      .filter((u): u is string => Boolean(u) && /^https:\/\/i\.etsystatic\.com\//.test(u))
      .slice(0, 10);
    const variations = [1, 2]
      .map((n) => (r[`VARIATION ${n} VALUES`] ? `${r[`VARIATION ${n} NAME`] || r[`VARIATION ${n} TYPE`] || "Option"}: ${r[`VARIATION ${n} VALUES`]}` : null))
      .filter(Boolean);
    return {
      ok: true,
      draft: {
        title,
        description: (r.DESCRIPTION ?? "").slice(0, 20_000),
        priceBase: base.toFixed(2),
        quantity: Math.max(0, Math.floor(Number(r.QUANTITY) || 0)),
        tags: splitTags(r.TAGS ?? "").slice(0, 13),
        material: splitTags(r.MATERIALS ?? "")[0] ?? null,
        sku: r.SKU ? r.SKU.replace(/[^A-Za-z0-9._-]/g, "-").slice(0, 60).toUpperCase() : null,
        images,
        variationNote: variations.length ? `Etsy variations (set sizes & prices manually): ${variations.join(" · ")}` : null,
      },
    };
  });
}
