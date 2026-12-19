"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import type { ActionResult } from "@/lib/action";
import { addToCart } from "@/app/actions/cart";

export async function toggleWishlist(productId: string): Promise<ActionResult<{ saved: boolean }>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "LOGIN_REQUIRED" };
  const product = await db.product.findFirst({ where: { id: productId, status: "ACTIVE", deletedAt: null }, select: { id: true } });
  if (!product) return { ok: false, error: "Product not found." };
  const wishlist = await db.wishlist.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id } });
  const existing = await db.wishlistItem.findUnique({ where: { wishlistId_productId: { wishlistId: wishlist.id, productId } } });
  if (existing) await db.wishlistItem.delete({ where: { id: existing.id } });
  else await db.wishlistItem.create({ data: { wishlistId: wishlist.id, productId } });
  revalidatePath("/wishlist");
  revalidatePath("/account");
  return { ok: true, data: { saved: !existing }, message: existing ? "Removed from wishlist" : "Saved to wishlist" };
}

export async function moveWishlistToCart(productId: string, variantId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "LOGIN_REQUIRED" };
  const variant = await db.productVariant.findFirst({ where: { id: variantId, productId } });
  if (!variant) return { ok: false, error: "Choose a size." };
  const added = await addToCart({ variantId, quantity: 1 });
  if (!added.ok) return added;
  await db.wishlistItem.deleteMany({ where: { wishlist: { userId: user.id }, productId } });
  revalidatePath("/wishlist");
  return { ok: true, message: "Moved to your cart" };
}
