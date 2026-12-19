import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getCartQuote } from "@/lib/cart";
import { getCurrencyContext } from "@/lib/currency";
import { quoteView } from "@/lib/quote-view";
import { COUNTRIES } from "@/lib/countries";
import { CartLines, CartSummary } from "@/components/store/cart-client";

export const metadata: Metadata = { title: "Your Cart", robots: { index: false } };

export default async function CartPage() {
  const [{ quote }, ctx] = await Promise.all([getCartQuote(), getCurrencyContext()]);
  const view = quoteView(quote, ctx);
  const variantIds = quote.lines.map((l) => l.productId);
  const siblings = await db.productVariant.findMany({ where: { productId: { in: variantIds }, active: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, productId: true } });
  const options: Record<string, { id: string; name: string }[]> = {};
  for (const s of siblings) (options[s.productId] ??= []).push({ id: s.id, name: s.name });

  return (
    <div className="container-page py-12 lg:py-16">
      <h1 className="text-4xl sm:text-5xl">Your cart</h1>
      {view.lines.length === 0 ? (
        <div className="py-24 text-center">
          <p className="font-display text-2xl">Your cart is empty</p>
          <p className="mt-2 text-sm text-muted-foreground">Discover handmade rugs for every room.</p>
          <Link href="/shop" className="mt-8 inline-flex h-12 items-center bg-foreground px-8 text-xs tracking-[0.2em] text-background uppercase">Shop rugs</Link>
        </div>
      ) : (
        <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_400px]">
          <CartLines lines={view.lines} variantOptions={options} />
          <CartSummary view={view} countries={COUNTRIES.map((c) => ({ code: c.code, name: c.name }))} />
        </div>
      )}
    </div>
  );
}
