"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { COUNTRY_COOKIE, getOrCreateCart, MAX_LINE_QUANTITY, findCurrentCart } from "@/lib/cart";
import { availableQuantity } from "@/lib/inventory";
import { failure, type ActionResult } from "@/lib/action";
import { normalizeCode } from "@/lib/pricing/coupons";
import { rateLimit } from "@/lib/rate-limit";
import { isValidCountry } from "@/lib/countries";
import { getCurrentUser } from "@/lib/session";
import { loadCoupon } from "@/lib/pricing/load";
import { COUPON_ERROR_MESSAGES } from "@/lib/pricing/coupons";

const addSchema = z.object({ variantId: z.string().min(1).max(64), quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY) });

async function sellableVariant(variantId: string) {
  const v = await db.productVariant.findUnique({ where: { id: variantId }, include: { inventory: true, product: true } });
  if (!v || !v.active || v.product.status !== "ACTIVE" || v.product.deletedAt) return null;
  return v;
}

export async function addToCart(input: { variantId: string; quantity: number }): Promise<ActionResult<{ count: number }>> {
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid quantity." };
  try {
    const v = await sellableVariant(parsed.data.variantId);
    if (!v) return { ok: false, error: "This rug is no longer available." };
    const cart = await getOrCreateCart();
    const existing = await db.cartItem.findUnique({ where: { cartId_variantId: { cartId: cart.id, variantId: v.id } } });
    const wanted = Math.min(MAX_LINE_QUANTITY, (existing?.quantity ?? 0) + parsed.data.quantity);
    const available = availableQuantity(v.inventory);
    if (available <= 0) return { ok: false, error: "Sorry, this size is sold out." };
    if (wanted > available) return { ok: false, error: `Only ${available} available in this size.` };
    await db.cartItem.upsert({
      where: { cartId_variantId: { cartId: cart.id, variantId: v.id } },
      update: { quantity: wanted },
      create: { cartId: cart.id, variantId: v.id, quantity: wanted },
    });
    const agg = await db.cartItem.aggregate({ where: { cartId: cart.id }, _sum: { quantity: true } });
    revalidatePath("/", "layout");
    return { ok: true, data: { count: agg._sum.quantity ?? 0 }, message: "Added to your cart" };
  } catch (err) {
    return failure(err);
  }
}

async function ownedItem(itemId: string) {
  const cart = await findCurrentCart();
  if (!cart) return null;
  return db.cartItem.findFirst({ where: { id: itemId, cartId: cart.id } });
}

export async function updateCartItem(itemId: string, quantity: number): Promise<ActionResult> {
  try {
    const item = await ownedItem(itemId);
    if (!item) return { ok: false, error: "Item not found." };
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_LINE_QUANTITY) return { ok: false, error: "Invalid quantity." };
    if (quantity === 0) {
      await db.cartItem.delete({ where: { id: item.id } });
    } else {
      const v = await sellableVariant(item.variantId);
      if (!v) return { ok: false, error: "This rug is no longer available." };
      const available = availableQuantity(v.inventory);
      if (quantity > available) return { ok: false, error: `Only ${available} available.` };
      await db.cartItem.update({ where: { id: item.id }, data: { quantity } });
    }
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}

export async function removeCartItem(itemId: string): Promise<ActionResult> {
  return updateCartItem(itemId, 0);
}

export async function changeCartVariant(itemId: string, variantId: string): Promise<ActionResult> {
  try {
    const item = await ownedItem(itemId);
    if (!item) return { ok: false, error: "Item not found." };
    const current = await db.productVariant.findUnique({ where: { id: item.variantId } });
    const next = await sellableVariant(variantId);
    if (!current || !next || next.productId !== current.productId) return { ok: false, error: "That option is not available." };
    const available = availableQuantity(next.inventory);
    if (available <= 0) return { ok: false, error: "That size is sold out." };
    await db.$transaction(async (tx) => {
      const clash = await tx.cartItem.findUnique({ where: { cartId_variantId: { cartId: item.cartId, variantId } } });
      if (clash) {
        await tx.cartItem.update({ where: { id: clash.id }, data: { quantity: Math.min(available, MAX_LINE_QUANTITY, clash.quantity + item.quantity) } });
        await tx.cartItem.delete({ where: { id: item.id } });
      } else {
        await tx.cartItem.update({ where: { id: item.id }, data: { variantId, quantity: Math.min(item.quantity, available) } });
      }
    });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return failure(err);
  }
}

export async function applyCoupon(code: string): Promise<ActionResult> {
  const rl = await rateLimit("coupon", 15, 300);
  if (!rl.ok) return { ok: false, error: "Too many attempts. Please wait a few minutes." };
  const normalized = normalizeCode(code ?? "");
  if (!normalized || normalized.length > 40) return { ok: false, error: "Enter a coupon code." };
  try {
    const user = await getCurrentUser();
    const loaded = await loadCoupon(normalized, { userId: user?.id ?? null, email: user?.email ?? null });
    if (!loaded.ok) return { ok: false, error: COUPON_ERROR_MESSAGES[loaded.error] };
    const cart = await getOrCreateCart();
    await db.cart.update({ where: { id: cart.id }, data: { couponCode: normalized } });
    revalidatePath("/cart");
    revalidatePath("/checkout");
    return { ok: true, message: "Coupon applied" };
  } catch (err) {
    return failure(err);
  }
}

export async function removeCoupon(): Promise<ActionResult> {
  const cart = await findCurrentCart();
  if (cart) await db.cart.update({ where: { id: cart.id }, data: { couponCode: null } });
  revalidatePath("/cart");
  revalidatePath("/checkout");
  return { ok: true };
}

export async function setShippingCountry(country: string): Promise<ActionResult> {
  const code = country.toUpperCase();
  if (!isValidCountry(code)) return { ok: false, error: "Unknown country." };
  (await cookies()).set(COUNTRY_COOKIE, code, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  const cart = await findCurrentCart();
  if (cart) await db.cart.update({ where: { id: cart.id }, data: { country: code } });
  revalidatePath("/cart");
  revalidatePath("/checkout");
  return { ok: true };
}
