"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { RugImage } from "@/components/store/rug-image";
import { PriceTag } from "@/components/store/price";
import { Button } from "@/components/ui/button";
import { moveWishlistToCart, toggleWishlist } from "@/app/actions/wishlist";
import type { CardData } from "@/lib/card-data";

function Item({ item }: { item: CardData }) {
  const [variant, setVariant] = useState(item.variants.find((v) => v.available)?.id ?? "");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="flex flex-col">
      <Link href={`/products/${item.slug}`} className="relative aspect-[4/5] bg-muted"><RugImage src={item.image} alt={item.alt} fill sizes="300px" /></Link>
      <Link href={`/products/${item.slug}`} className="mt-3 font-display text-lg hover:text-brand">{item.title}</Link>
      <PriceTag price={item.priceText} compareAt={item.compareText} percent={item.percent} from={item.from} size="sm" />
      <select value={variant} onChange={(e) => setVariant(e.target.value)} aria-label="Size" className="mt-3 h-9 border border-border bg-card px-2 text-sm">
        {item.variants.map((v) => <option key={v.id} value={v.id} disabled={!v.available}>{v.name}{!v.available ? " — sold out" : ""}</option>)}
      </select>
      <div className="mt-2 flex gap-2">
        <Button size="sm" className="flex-1 rounded-none" disabled={pending || !variant} onClick={() => start(async () => { const r = await moveWishlistToCart(item.id, variant); if (r.ok) toast.success(r.message); else toast.error(r.error); router.refresh(); })}>Move to cart</Button>
        <Button size="sm" variant="outline" className="rounded-none" disabled={pending} onClick={() => start(async () => { await toggleWishlist(item.id); router.refresh(); })}>Remove</Button>
      </div>
    </div>
  );
}

export function WishlistItems({ items }: { items: CardData[] }) {
  return <div className="mt-10 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 xl:grid-cols-4">{items.map((i) => <Item key={i.id} item={i} />)}</div>;
}
