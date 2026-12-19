"use server";

import { productsByIds } from "@/lib/catalog";
import { getCurrencyContext } from "@/lib/currency";
import { toCardData, type CardData } from "@/lib/card-data";
import { getSavedProductIds } from "@/lib/wishlist";

/** Public product card data for client widgets (recently viewed). Only published products are returned. */
export async function getProductCards(ids: string[]): Promise<CardData[]> {
  const clean = ids.filter((id) => typeof id === "string" && id.length < 64).slice(0, 8);
  const [items, ctx, saved] = await Promise.all([productsByIds(clean), getCurrencyContext(), getSavedProductIds()]);
  return items.map((i) => toCardData(i, ctx, saved));
}
