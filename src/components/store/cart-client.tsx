"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, Minus, Plus, Tag, X } from "lucide-react";
import { RugImage } from "@/components/store/rug-image";
import { Button } from "@/components/ui/button";
import { applyCoupon, changeCartVariant, removeCartItem, removeCoupon, setShippingCountry, updateCartItem } from "@/app/actions/cart";
import type { QuoteView } from "@/lib/quote-view";
import { cn } from "@/lib/utils";

type Line = QuoteView["lines"][number];

export function CartLines({ lines, variantOptions }: { lines: Line[]; variantOptions: Record<string, { id: string; name: string }[]> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error ?? "Could not update cart");
      router.refresh();
    });

  return (
    <ul className={cn("divide-y divide-border border-y border-border transition-opacity", pending && "opacity-60")} aria-busy={pending}>
      {lines.map((l) => (
        <li key={l.key} className="grid grid-cols-[96px_1fr] gap-5 py-6 sm:grid-cols-[120px_1fr]">
          <Link href={`/products/${l.slug}`} className="relative aspect-[4/5] overflow-hidden bg-muted">
            <RugImage src={l.imageUrl} alt={l.title} fill sizes="120px" />
          </Link>
          <div className="flex flex-col gap-2">
            <div className="flex justify-between gap-4">
              <Link href={`/products/${l.slug}`} className="font-display text-xl leading-tight hover:text-brand">{l.title}</Link>
              <div className="text-right text-sm">
                <p>{l.totalText}</p>
                {l.discountText && <p className="text-xs text-muted-foreground line-through">{l.subtotalText}</p>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              {l.cartItemId && (variantOptions[l.productId]?.length ?? 0) > 1 ? (
                <label className="flex items-center gap-2">
                  <span className="sr-only">Size</span>
                  <select value={l.variantId} onChange={(e) => run(() => changeCartVariant(l.cartItemId!, e.target.value))} className="h-8 border border-border bg-card px-2 text-sm text-foreground">
                    {variantOptions[l.productId].map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                  </select>
                </label>
              ) : (
                <span>{l.variantName}</span>
              )}
              <span>· {l.unitText} each</span>
              {l.compareText && <span className="line-through">{l.compareText}</span>}
            </div>
            <p className="text-xs text-muted-foreground">{l.madeToOrder ? `Made to order · ~${l.productionDays} days production` : "Ready to ship"}</p>
            {l.issue && <p className="text-sm text-destructive">{l.issue}</p>}
            {l.cartItemId && (
              <div className="mt-auto flex items-center justify-between">
                <div className="flex h-9 items-center border border-border">
                  <button type="button" aria-label="Decrease quantity" className="flex h-full w-9 items-center justify-center" onClick={() => run(() => updateCartItem(l.cartItemId!, l.quantity - 1))}><Minus className="size-3" /></button>
                  <span className="w-8 text-center text-sm tabular-nums">{l.quantity}</span>
                  <button type="button" aria-label="Increase quantity" className="flex h-full w-9 items-center justify-center disabled:opacity-40" disabled={l.available !== null && l.quantity >= l.available} onClick={() => run(() => updateCartItem(l.cartItemId!, l.quantity + 1))}><Plus className="size-3" /></button>
                </div>
                <button type="button" onClick={() => run(() => removeCartItem(l.cartItemId!))} className="text-xs underline underline-offset-4">Remove</button>
              </div>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function CouponForm({ view }: { view: QuoteView }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [pending, start] = useTransition();
  const apply = () => {
    if (!code || pending) return;
    start(async () => {
      const res = await applyCoupon(code);
      if (res.ok) { toast.success("Coupon applied"); setCode(""); }
      else toast.error(res.error);
      router.refresh();
    });
  };
  return (
    <div className="space-y-2">
      {view.coupon ? (
        <div className="flex items-center justify-between border border-dashed border-brand px-3 py-2 text-sm">
          <span className="flex items-center gap-2"><Tag className="size-3.5 text-brand" /> {view.coupon.code}</span>
          <button type="button" aria-label="Remove coupon" onClick={() => start(async () => { await removeCoupon(); router.refresh(); })}><X className="size-3.5" /></button>
        </div>
      ) : (
        // Not a <form>: this sits inside the checkout form, and nested forms are invalid HTML.
        <div className="flex gap-2">
          <label htmlFor="coupon" className="sr-only">Coupon code</label>
          <input
            id="coupon"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } }}
            placeholder="Coupon code"
            className="h-10 flex-1 border border-input bg-card px-3 text-sm uppercase"
          />
          <Button type="button" onClick={apply} variant="outline" className="h-10 rounded-none" disabled={pending || !code}>{pending ? <Loader2 className="animate-spin" /> : "Apply"}</Button>
        </div>
      )}
      {view.couponMessage && <p className="text-xs text-destructive" role="alert">{view.couponCode}: {view.couponMessage}</p>}
    </div>
  );
}

export function SummaryRows({ view }: { view: QuoteView }) {
  return (
    <dl className="space-y-2.5 text-sm">
      <div className="flex justify-between"><dt>Subtotal</dt><dd>{view.subtotal}</dd></div>
      {view.discounts.map((d) => (
        <div key={d.name} className="flex justify-between text-brand"><dt>{d.name}</dt><dd>−{d.amount}</dd></div>
      ))}
      {view.coupon?.amount && <div className="flex justify-between text-brand"><dt>Coupon {view.coupon.code}</dt><dd>−{view.coupon.amount}</dd></div>}
      <div className="flex justify-between"><dt>Shipping</dt><dd>{view.shipping ?? "Select country"}</dd></div>
      {view.shippingDiscount && <div className="flex justify-between text-brand"><dt>Free shipping coupon</dt><dd>−{view.shippingDiscount}</dd></div>}
      {view.tax && <div className="flex justify-between"><dt>{view.taxLabel}{view.taxInclusive ? " (included)" : ""}</dt><dd>{view.tax}</dd></div>}
      <div className="flex justify-between border-t border-border pt-3 text-base"><dt className="font-medium">Total</dt><dd className="font-medium">{view.total} <span className="text-xs text-muted-foreground">{view.currency}</span></dd></div>
    </dl>
  );
}

export function CountrySelect({ value, countries }: { value: string | null; countries: { code: string; name: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label className="block text-sm">
      <span className="eyebrow mb-2 block">Ship to</span>
      <select
        value={value ?? ""}
        disabled={pending}
        onChange={(e) => start(async () => { await setShippingCountry(e.target.value); router.refresh(); })}
        className="h-10 w-full border border-input bg-card px-3"
      >
        <option value="" disabled>Select a country</option>
        {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
      </select>
    </label>
  );
}

export function CartSummary({ view, countries }: { view: QuoteView; countries: { code: string; name: string }[] }) {
  const blocked = view.issues.length > 0;
  return (
    <aside className="h-fit space-y-6 border border-border bg-card p-6 lg:sticky lg:top-28">
      <h2 className="font-display text-2xl">Order summary</h2>
      <CountrySelect value={view.country} countries={countries} />
      {view.country && view.estimate && <p className="text-xs text-muted-foreground">Estimated delivery: {view.estimate} (via {view.shippingOptions.find((o) => o.id === view.selectedShippingId)?.name}). Estimates include production time.</p>}
      <CouponForm view={view} />
      <SummaryRows view={view} />
      {view.dutiesNote && <p className="text-xs leading-5 text-muted-foreground">{view.dutiesNote}</p>}
      {blocked && <ul className="space-y-1 text-sm text-destructive" role="alert">{view.issues.map((i) => <li key={i}>{i}</li>)}</ul>}
      <Button asChild={!blocked} disabled={blocked} className="h-12 w-full rounded-none text-xs tracking-[0.2em] uppercase">
        {blocked ? <span>Resolve cart issues</span> : <Link href="/checkout">Checkout</Link>}
      </Button>
      <p className="text-center text-xs text-muted-foreground">Secure checkout · Final shipping chosen at checkout</p>
    </aside>
  );
}
