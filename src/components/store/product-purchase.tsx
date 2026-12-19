"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PriceTag } from "@/components/store/price";
import { WishlistButton } from "@/components/store/wishlist-button";
import { addToCart } from "@/app/actions/cart";
import { cn } from "@/lib/utils";

export interface PurchaseVariant {
  id: string;
  name: string;
  size: string | null;
  color: string | null;
  sku: string;
  priceText: string;
  compareText: string | null;
  percent: number;
  discountName: string | null;
  available: number | null; // null = unlimited
}

export function ProductPurchase({
  productId,
  variants,
  saved,
  madeToOrder,
  productionDays,
  allowCustomSize,
  productTitle,
}: {
  productId: string;
  variants: PurchaseVariant[];
  saved: boolean;
  madeToOrder: boolean;
  productionDays: number;
  allowCustomSize: boolean;
  productTitle: string;
}) {
  const router = useRouter();
  const colors = useMemo(() => [...new Set(variants.map((v) => v.color).filter(Boolean))] as string[], [variants]);
  const firstAvailable = variants.find((v) => v.available === null || v.available > 0) ?? variants[0];
  const [color, setColor] = useState<string | null>(firstAvailable?.color ?? null);
  const visible = colors.length > 1 ? variants.filter((v) => v.color === color) : variants;
  const [variantId, setVariantId] = useState<string | undefined>(firstAvailable?.id);
  const variant = variants.find((v) => v.id === variantId) ?? visible[0];
  const [qty, setQty] = useState(1);
  const [pending, start] = useTransition();
  const soldOut = !variant || (variant.available !== null && variant.available <= 0);
  const maxQty = Math.min(20, variant?.available ?? 20);

  const add = (buyNow: boolean) =>
    start(async () => {
      if (!variant) return;
      const res = await addToCart({ variantId: variant.id, quantity: qty });
      if (!res.ok) return void toast.error(res.error);
      if (buyNow) router.push("/checkout");
      else {
        toast.success(`${productTitle} added to your cart`, { action: { label: "View cart", onClick: () => router.push("/cart") } });
        router.refresh();
      }
    });

  return (
    <div className="space-y-7">
      {variant && (
        <div>
          <PriceTag price={variant.priceText} compareAt={variant.compareText} percent={variant.percent} size="lg" />
          {variant.discountName && <p className="mt-2 text-xs text-brand">{variant.discountName} applied automatically</p>}
          <p className="mt-2 text-xs text-muted-foreground">Coupon codes can be applied at checkout. Taxes &amp; shipping calculated at checkout.</p>
        </div>
      )}

      {colors.length > 1 && (
        <fieldset>
          <legend className="eyebrow mb-3">Colour — <span className="text-foreground normal-case tracking-normal">{color}</span></legend>
          <div className="flex flex-wrap gap-2">
            {colors.map((c) => (
              <button key={c} type="button" aria-pressed={c === color} onClick={() => { setColor(c); setVariantId(variants.find((v) => v.color === c)?.id); }} className={cn("h-10 border px-4 text-sm", c === color ? "border-foreground" : "border-border hover:border-foreground")}>
                {c}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset>
        <legend className="eyebrow mb-3">Size — <span className="text-foreground normal-case tracking-normal">{variant?.name}</span></legend>
        <div className="flex flex-wrap gap-2" role="radiogroup">
          {visible.map((v) => {
            const out = v.available !== null && v.available <= 0;
            return (
              <button
                key={v.id}
                type="button"
                role="radio"
                aria-checked={v.id === variant?.id}
                onClick={() => { setVariantId(v.id); setQty(1); }}
                className={cn(
                  "min-w-20 border px-4 py-2.5 text-sm transition-colors",
                  v.id === variant?.id ? "border-foreground bg-foreground text-background" : "border-border hover:border-foreground",
                  out && "text-muted-foreground line-through",
                )}
              >
                {v.size ?? v.name}
              </button>
            );
          })}
        </div>
        {allowCustomSize && (
          <Link href={`/custom-rugs?product=${encodeURIComponent(productTitle)}`} className="mt-3 inline-block text-xs underline underline-offset-4">
            Need a different size? Request a custom size
          </Link>
        )}
      </fieldset>

      <div className="text-sm">
        {madeToOrder ? (
          <p><span className="font-medium">Made to order</span> — handcrafted for you in about {productionDays} days, then shipped.</p>
        ) : soldOut ? (
          <p className="text-destructive">Sold out in this size.</p>
        ) : variant?.available !== null && (variant?.available ?? 0) <= 3 ? (
          <p><span className="font-medium">Ready to ship</span> — only {variant?.available} left.</p>
        ) : (
          <p><span className="font-medium">Ready to ship</span> — dispatched within 2–3 business days.</p>
        )}
        {variant && <p className="mt-1 text-xs text-muted-foreground">SKU: {variant.sku}</p>}
      </div>

      <div className="flex gap-3">
        <div className="flex h-12 items-center border border-border" aria-label="Quantity">
          <button type="button" aria-label="Decrease quantity" className="flex h-full w-10 items-center justify-center disabled:opacity-40" disabled={qty <= 1} onClick={() => setQty((q) => q - 1)}><Minus className="size-3.5" /></button>
          <span className="w-8 text-center text-sm tabular-nums" aria-live="polite">{qty}</span>
          <button type="button" aria-label="Increase quantity" className="flex h-full w-10 items-center justify-center disabled:opacity-40" disabled={qty >= maxQty} onClick={() => setQty((q) => q + 1)}><Plus className="size-3.5" /></button>
        </div>
        <Button className="h-12 flex-1 rounded-none text-xs tracking-[0.2em] uppercase" disabled={pending || soldOut} onClick={() => add(false)}>
          {pending ? <Loader2 className="animate-spin" /> : soldOut ? "Sold out" : "Add to cart"}
        </Button>
        <WishlistButton productId={productId} saved={saved} withLabel className="h-12" />
      </div>
      <Button variant="outline" className="h-12 w-full rounded-none border-foreground text-xs tracking-[0.2em] uppercase" disabled={pending || soldOut} onClick={() => add(true)}>
        Buy now
      </Button>
    </div>
  );
}
