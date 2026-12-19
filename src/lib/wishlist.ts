import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

export const getSavedProductIds = cache(async (): Promise<Set<string>> => {
  const user = await getCurrentUser();
  if (!user) return new Set();
  const items = await db.wishlistItem.findMany({ where: { wishlist: { userId: user.id } }, select: { productId: true } });
  return new Set(items.map((i) => i.productId));
});
