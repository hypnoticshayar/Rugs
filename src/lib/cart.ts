import "server-only";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { db, type Tx } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { toCents } from "@/lib/money";
import { availableQuantity } from "@/lib/inventory";
import { calculatePricing, type PricingLine, type PricingResult } from "@/lib/pricing/engine";
import { customerOrderCount, loadActiveDiscounts, loadCoupon } from "@/lib/pricing/load";
import { COUPON_ERROR_MESSAGES, type CouponValidationError } from "@/lib/pricing/coupons";
import { estimateDelivery, findZone, quoteShipping, toZoneInput, type ShippingOption } from "@/lib/shipping";

export const CART_COOKIE = "ttr_cart";
export const COUNTRY_COOKIE = "ttr_country";
export const MAX_LINE_QUANTITY = 20;
const READY_TO_SHIP_HANDLING_DAYS = 3;

// ─────────────────────────────────────────────────────────────
// Cart identity
// ─────────────────────────────────────────────────────────────

/** Read-only lookup, safe to call from Server Components. */
export async function findCurrentCart() {
  const user = await getCurrentUser();
  if (user) return db.cart.findUnique({ where: { userId: user.id } });
  const token = (await cookies()).get(CART_COOKIE)?.value;
  if (!token) return null;
  return db.cart.findUnique({ where: { guestToken: token } });
}

/** Get or create the cart. Only call from Server Actions / Route Handlers (may set a cookie). */
export async function getOrCreateCart() {
  const user = await getCurrentUser();
  if (user) {
    await mergeGuestCartInto(user.id);
    return db.cart.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id } });
  }
  const jar = await cookies();
  const token = jar.get(CART_COOKIE)?.value;
  if (token) {
    const existing = await db.cart.findUnique({ where: { guestToken: token } });
    if (existing) return existing;
  }
  const newToken = randomBytes(24).toString("base64url");
  jar.set(CART_COOKIE, newToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 60,
  });
  return db.cart.create({ data: { guestToken: newToken } });
}

/** Moves a guest cart's items into the user's cart after sign-in. */
export async function mergeGuestCartInto(userId: string) {
  const jar = await cookies();
  const token = jar.get(CART_COOKIE)?.value;
  if (!token) return;
  const guest = await db.cart.findUnique({ where: { guestToken: token }, include: { items: true } });
  if (guest) {
    await db.$transaction(async (tx) => {
      const cart = await tx.cart.upsert({ where: { userId }, update: {}, create: { userId } });
      for (const item of guest.items) {
        await tx.cartItem.upsert({
          where: { cartId_variantId: { cartId: cart.id, variantId: item.variantId } },
          update: { quantity: { increment: item.quantity } },
          create: { cartId: cart.id, variantId: item.variantId, quantity: item.quantity },
        });
      }
      if (guest.couponCode && !cart.couponCode) {
        await tx.cart.update({ where: { id: cart.id }, data: { couponCode: guest.couponCode } });
      }
      await tx.cart.delete({ where: { id: guest.id } });
    });
  }
  jar.delete(CART_COOKIE);
}

// ─────────────────────────────────────────────────────────────
// Quote (pricing + shipping + tax) — the single source of truth
// ─────────────────────────────────────────────────────────────

export interface QuoteRequestItem {
  variantId: string;
  quantity: number;
  cartItemId?: string;
}

export interface QuoteLine {
  key: string;
  cartItemId?: string;
  productId: string;
  productTitle: string;
  productSlug: string;
  variantId: string;
  variantName: string;
  sku: string;
  size: string | null;
  color: string | null;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  compareAtPrice: number | null;
  lineSubtotal: number;
  discount: number;
  lineTotal: number;
  available: number | null; // null = unlimited
  madeToOrder: boolean;
  productionDays: number;
  weightKg: number;
  categoryIds: string[];
  shippingProfileId: string | null;
  issue: string | null;
}

export interface Quote {
  lines: QuoteLine[];
  pricing: PricingResult;
  shippingOptions: ShippingOption[];
  selectedShipping: ShippingOption | null;
  zone: {
    id: string;
    name: string;
    taxLabel: string | null;
    taxRate: number;
    taxInclusive: boolean;
    dutiesPolicy: "BUYER_PAYS" | "INCLUDED" | "NOT_APPLICABLE";
    dutiesNote: string | null;
  } | null;
  country: string | null;
  couponCode: string | null;
  couponId: string | null;
  couponMessage: string | null;
  estimate: { min: Date; max: Date } | null;
  issues: string[];
  itemCount: number;
}

export interface QuoteOptions {
  items: QuoteRequestItem[];
  country?: string | null;
  shippingMethodId?: string | null;
  couponCode?: string | null;
  customer: { userId: string | null; email: string | null };
  client?: Tx | typeof db;
  now?: Date;
}

export async function buildQuote(opts: QuoteOptions): Promise<Quote> {
  const client = opts.client ?? db;
  const now = opts.now ?? new Date();
  const variantIds = [...new Set(opts.items.map((i) => i.variantId))];
  const variants = await client.productVariant.findMany({
    where: { id: { in: variantIds } },
    include: {
      inventory: true,
      product: {
        include: {
          images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1 },
          categories: { select: { categoryId: true } },
        },
      },
    },
  });
  const byId = new Map(variants.map((v) => [v.id, v]));
  const issues: string[] = [];
  const lines: QuoteLine[] = [];

  for (const item of opts.items) {
    const v = byId.get(item.variantId);
    if (!v) {
      issues.push("An item in your cart is no longer available and was skipped.");
      continue;
    }
    const p = v.product;
    const available = availableQuantity(v.inventory);
    let issue: string | null = null;
    if (p.status !== "ACTIVE" || p.deletedAt || !v.active) issue = "This item is no longer available.";
    else if (available <= 0) issue = "Sold out.";
    else if (item.quantity > available) issue = `Only ${available} available.`;
    if (issue) issues.push(`${p.title} (${v.name}): ${issue}`);
    const unitPrice = toCents(v.price);
    lines.push({
      key: v.id,
      cartItemId: item.cartItemId,
      productId: p.id,
      productTitle: p.title,
      productSlug: p.slug,
      variantId: v.id,
      variantName: v.name,
      sku: v.sku,
      size: v.size,
      color: v.color,
      imageUrl: p.images[0]?.url ?? null,
      quantity: item.quantity,
      unitPrice,
      compareAtPrice: v.compareAtPrice ? toCents(v.compareAtPrice) : null,
      lineSubtotal: unitPrice * item.quantity,
      discount: 0,
      lineTotal: unitPrice * item.quantity,
      available: Number.isFinite(available) ? available : null,
      madeToOrder: p.availability === "MADE_TO_ORDER",
      productionDays:
        p.availability === "MADE_TO_ORDER" ? (v.productionDays ?? p.productionDays) : READY_TO_SHIP_HANDLING_DAYS,
      weightKg: Number((v.weightKg ?? p.weightKg).toString()),
      categoryIds: p.categories.map((c) => c.categoryId),
      shippingProfileId: p.shippingProfileId,
      issue,
    });
  }

  const priceable = lines.filter((l) => !l.issue);
  const pricingLines: PricingLine[] = priceable.map((l) => ({
    key: l.key,
    productId: l.productId,
    variantId: l.variantId,
    categoryIds: l.categoryIds,
    unitPrice: l.unitPrice,
    compareAtPrice: l.compareAtPrice,
    quantity: l.quantity,
  }));

  const discounts = await loadActiveDiscounts(now, client);
  const isFirstOrder = (await customerOrderCount(opts.customer, client)) === 0;
  const customerCtx = { isRegistered: Boolean(opts.customer.userId), isFirstOrder };

  // Coupon
  let couponMessage: string | null = null;
  let couponRule = null;
  let couponId: string | null = null;
  if (opts.couponCode) {
    const loaded = await loadCoupon(opts.couponCode, opts.customer, client, now);
    if (loaded.ok) {
      couponRule = loaded.rule;
      couponId = loaded.id;
    } else couponMessage = COUPON_ERROR_MESSAGES[loaded.error];
  }

  // First pass (no shipping) → merchandise subtotal for free-shipping thresholds.
  const firstPass = calculatePricing({ lines: pricingLines, discounts, coupon: couponRule, customer: customerCtx });

  // Shipping
  const country = opts.country?.toUpperCase() ?? null;
  let zone: Quote["zone"] = null;
  let shippingOptions: ShippingOption[] = [];
  if (country) {
    const zones = await client.shippingZone.findMany({
      where: { active: true },
      include: { methods: { where: { active: true }, include: { rates: true } } },
    });
    const z = findZone(zones, country);
    if (z) {
      const zi = toZoneInput(z);
      zone = {
        id: z.id,
        name: z.name,
        taxLabel: z.taxLabel,
        taxRate: zi.taxRate,
        taxInclusive: z.taxInclusive,
        dutiesPolicy: z.dutiesPolicy,
        dutiesNote: z.dutiesNote,
      };
      shippingOptions = quoteShipping(
        zi,
        priceable.map((l) => ({ profileId: l.shippingProfileId, quantity: l.quantity, weightKg: l.weightKg })),
        firstPass.subtotal - firstPass.discountTotal,
      );
    }
  }
  const selectedShipping =
    shippingOptions.find((o) => o.methodId === opts.shippingMethodId) ?? shippingOptions[0] ?? null;

  const pricing = calculatePricing({
    lines: pricingLines,
    discounts,
    coupon: couponRule,
    customer: customerCtx,
    shipping: selectedShipping?.cost ?? null,
    tax: zone ? { rate: zone.taxRate, inclusive: zone.taxInclusive } : null,
  });
  if (couponRule && pricing.couponError) {
    couponMessage = COUPON_ERROR_MESSAGES[pricing.couponError as CouponValidationError];
    couponId = null;
  }

  for (const pl of pricing.lines) {
    const line = lines.find((l) => l.key === pl.key)!;
    line.discount = pl.discountTotal;
    line.lineTotal = pl.lineTotal;
  }

  const maxProduction = Math.max(0, ...priceable.map((l) => l.productionDays));
  const estimate =
    selectedShipping && priceable.length
      ? estimateDelivery(maxProduction, selectedShipping.minTransitDays, selectedShipping.maxTransitDays, now)
      : null;

  if (country && !zone) issues.push("We don't currently ship to the selected country. Please contact us for a quote.");
  else if (country && zone && priceable.length && shippingOptions.length === 0)
    issues.push("No shipping method is available for these items to the selected country. Please contact us.");

  return {
    lines,
    pricing,
    shippingOptions,
    selectedShipping,
    zone,
    country,
    couponCode: couponRule && !pricing.couponError ? couponRule.code : opts.couponCode ?? null,
    couponId,
    couponMessage,
    estimate,
    issues,
    itemCount: lines.reduce((n, l) => n + l.quantity, 0),
  };
}

/** Builds the quote for the current visitor's cart. */
export async function getCartQuote(overrides: { country?: string | null; shippingMethodId?: string | null } = {}) {
  const cart = await findCurrentCart();
  const user = await getCurrentUser();
  const jar = await cookies();
  const country = overrides.country ?? cart?.country ?? jar.get(COUNTRY_COOKIE)?.value ?? null;
  const items = cart
    ? await db.cartItem.findMany({ where: { cartId: cart.id }, orderBy: { createdAt: "asc" } })
    : [];
  const quote = await buildQuote({
    items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity, cartItemId: i.id })),
    country,
    shippingMethodId: overrides.shippingMethodId,
    couponCode: cart?.couponCode,
    customer: { userId: user?.id ?? null, email: user?.email ?? null },
  });
  return { cart, quote };
}

export async function getCartCount(): Promise<number> {
  const cart = await findCurrentCart();
  if (!cart) return 0;
  const agg = await db.cartItem.aggregate({ where: { cartId: cart.id }, _sum: { quantity: true } });
  return agg._sum.quantity ?? 0;
}
