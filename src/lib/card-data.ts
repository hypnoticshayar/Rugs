import "server-only";
import type { CardPricing, ProductWithCard } from "@/lib/catalog";
import { displayPrice, type CurrencyContext } from "@/lib/currency";
import { availableQuantity } from "@/lib/inventory";
import { toCents } from "@/lib/money";

export interface CardVariant {
  id: string;
  name: string;
  priceText: string;
  available: boolean;
}

export interface CardData {
  id: string;
  slug: string;
  title: string;
  image: string | null;
  hoverImage: string | null;
  alt: string;
  shortDescription: string | null;
  priceText: string;
  compareText: string | null;
  percent: number;
  from: boolean;
  badge: string | null;
  madeToOrder: boolean;
  productionDays: number;
  soldOut: boolean;
  saved: boolean;
  variants: CardVariant[];
}

export function toCardData(item: { product: ProductWithCard; pricing: CardPricing }, ctx: Pick<CurrencyContext, "code" | "rate">, savedIds: Set<string>): CardData {
  const { product: p, pricing } = item;
  const variants = p.variants.map((v) => ({
    id: v.id,
    name: v.name,
    priceText: displayPrice(toCents(v.price), ctx),
    available: availableQuantity(v.inventory) > 0,
  }));
  const soldOut = variants.length === 0 || variants.every((v) => !v.available);
  const badge = soldOut
    ? "Sold out"
    : pricing.percent > 0
      ? "Sale"
      : p.newArrival
        ? "New"
        : p.bestSeller
          ? "Best seller"
          : null;
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    image: p.images[0]?.url ?? null,
    hoverImage: p.images[1]?.url ?? null,
    alt: p.images[0]?.alt ?? p.title,
    shortDescription: p.shortDescription,
    priceText: displayPrice(pricing.price, ctx),
    compareText: pricing.compareAt ? displayPrice(pricing.compareAt, ctx) : null,
    percent: pricing.percent,
    from: pricing.hasRange,
    badge,
    madeToOrder: p.availability === "MADE_TO_ORDER",
    productionDays: p.productionDays,
    soldOut,
    saved: savedIds.has(p.id),
    variants,
  };
}
