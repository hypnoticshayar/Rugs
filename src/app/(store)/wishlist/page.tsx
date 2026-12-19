import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { cardPricing, getActiveDiscounts, productCardInclude } from "@/lib/catalog";
import { getCurrencyContext } from "@/lib/currency";
import { toCardData } from "@/lib/card-data";
import { WishlistItems } from "@/components/store/wishlist-items";

export const metadata: Metadata = { title: "Wishlist", robots: { index: false } };

export default async function WishlistPage() {
  const user = await requireUser("/wishlist");
  const [items, ctx, discounts] = await Promise.all([
    db.wishlistItem.findMany({ where: { wishlist: { userId: user.id }, product: { status: "ACTIVE", deletedAt: null } }, orderBy: { createdAt: "desc" }, include: { product: { include: productCardInclude } } }),
    getCurrencyContext(),
    getActiveDiscounts(),
  ]);
  const saved = new Set(items.map((i) => i.productId));
  const cards = items.map((i) => toCardData({ product: i.product, pricing: cardPricing(i.product, discounts) }, ctx, saved));
  return (
    <div className="container-page py-12 lg:py-16">
      <h1 className="text-4xl sm:text-5xl">Wishlist</h1>
      {cards.length === 0 ? (
        <p className="mt-8 text-sm text-muted-foreground">You haven&apos;t saved any rugs yet. <Link href="/shop" className="underline">Browse the collection</Link>.</p>
      ) : (
        <WishlistItems items={cards} />
      )}
    </div>
  );
}
