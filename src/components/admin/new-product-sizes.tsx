"use client";

import { useEffect, useState } from "react";
import { STANDARD_SIZES } from "@/lib/constants";
import { Plus, Trash2 } from "lucide-react";
// Same as inputCls in admin/ui (that module is server-only).
const inputCls = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:border-ring";

type Row = { key: number; size: string; price: string; compareAtPrice: string; stock: string };

// Same labels the shop's size filter uses, so filters stay consistent.
const COMMON_SIZES: readonly string[] = STANDARD_SIZES;

let nextKey = 1;
const blank = (size = ""): Row => ({ key: nextKey++, size, price: "", compareAtPrice: "", stock: "0" });

/**
 * Sizes & prices for a product that doesn't exist yet. Each row becomes a size option
 * (variant) with its own price, optional compare-at price and stock; submitted as JSON.
 */
export function NewProductSizes({ baseCurrency, onChange }: { baseCurrency: string; onChange?: (rows: { size: string; price: string }[]) => void }) {
  const [rows, setRows] = useState<Row[]>(() => [blank()]);
  useEffect(() => onChange?.(rows.map((r) => ({ size: r.size, price: r.price }))), [rows, onChange]);
  const update = (key: number, patch: Partial<Row>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const remove = (key: number) => setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  const used = new Set(rows.map((r) => r.size.trim().toLowerCase()));
  const addSize = (size = "") =>
    setRows((prev) => {
      // Fill an empty first row before adding new ones.
      const empty = prev.find((r) => !r.size.trim() && !r.price.trim());
      if (size && empty) return prev.map((r) => (r.key === empty.key ? { ...r, size } : r));
      return [...prev, blank(size)];
    });

  const payload = rows.map(({ size, price, compareAtPrice, stock }) => ({ size: size.trim(), price: price.trim(), compareAtPrice: compareAtPrice.trim(), stock: stock.trim() }));

  return (
    <div>
      <input type="hidden" name="sizes" value={JSON.stringify(payload)} />
      <p className="mb-4 text-xs text-muted-foreground">
        Add each size this rug is sold in, with its own price in {baseCurrency}. Customers pick a size on the product page and see that size&apos;s price; the shop shows “From” the lowest price.
      </p>

      <div className="mb-4 flex flex-wrap gap-1.5">
        <span className="mr-1 self-center text-xs text-muted-foreground">Quick add:</span>
        {COMMON_SIZES.filter((s) => !used.has(s.toLowerCase())).map((s) => (
          <button key={s} type="button" onClick={() => addSize(s)} className="rounded-full border border-border bg-background px-2.5 py-1 text-xs hover:border-brand hover:text-brand">
            + {s}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="pb-2 font-medium">Size</th>
              <th className="pb-2 pl-3 font-medium">Price ({baseCurrency})</th>
              <th className="pb-2 pl-3 font-medium">Compare-at price <span className="font-normal">(optional)</span></th>
              <th className="pb-2 pl-3 font-medium">Stock</th>
              <th className="sr-only">Remove</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key} className="align-top">
                <td className="py-1.5">
                  <input value={r.size} onChange={(e) => update(r.key, { size: e.target.value })} required maxLength={60} placeholder="e.g. 5x8 ft" aria-label={`Size ${i + 1}`} className={inputCls} />
                </td>
                <td className="py-1.5 pl-3">
                  <input value={r.price} onChange={(e) => update(r.key, { price: e.target.value })} required inputMode="decimal" pattern="\d{1,9}(\.\d{1,2})?" title="An amount like 120 or 120.50" placeholder="0.00" aria-label={`Price for size ${i + 1}`} className={inputCls} />
                </td>
                <td className="py-1.5 pl-3">
                  <input value={r.compareAtPrice} onChange={(e) => update(r.key, { compareAtPrice: e.target.value })} inputMode="decimal" pattern="\d{1,9}(\.\d{1,2})?" title="An amount like 150 or 150.50" placeholder="—" aria-label={`Compare-at price for size ${i + 1}`} className={inputCls} />
                </td>
                <td className="w-28 py-1.5 pl-3">
                  <input value={r.stock} onChange={(e) => update(r.key, { stock: e.target.value })} type="number" min={0} aria-label={`Stock for size ${i + 1}`} className={inputCls} />
                </td>
                <td className="w-10 py-1.5 pl-2">
                  <button type="button" onClick={() => remove(r.key)} disabled={rows.length === 1} aria-label={`Remove size ${i + 1}`} className="mt-1.5 rounded p-1.5 text-destructive hover:bg-destructive/10 disabled:opacity-30">
                    <Trash2 className="size-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <button type="button" onClick={() => addSize()} className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-dashed border-border px-3 py-2 text-sm hover:border-brand hover:text-brand">
        <Plus className="size-4" /> Add another size
      </button>
      <p className="mt-3 text-xs text-muted-foreground">Stock is tracked for ready-to-ship rugs. Compare-at price shows the size as on sale. You can edit sizes, prices and stock any time after creating the product.</p>
    </div>
  );
}
