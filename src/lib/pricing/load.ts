import "server-only";
import { db, type Tx } from "@/lib/db";
import { toCents } from "@/lib/money";
import type { AutoDiscount, CouponRule } from "@/lib/pricing/engine";
import { checkCouponRules, normalizeCode, type CouponValidationError } from "@/lib/pricing/coupons";

/** Discounts that are live right now (respecting their own window and their campaign's). */
export async function loadActiveDiscounts(now = new Date(), client: Tx | typeof db = db): Promise<AutoDiscount[]> {
  const rows = await client.discount.findMany({
    where: {
      active: true,
      deletedAt: null,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        {
          OR: [
            { campaignId: null },
            {
              campaign: {
                status: { in: ["ACTIVE", "SCHEDULED"] },
                startsAt: { lte: now },
                OR: [{ endsAt: null }, { endsAt: { gt: now } }],
              },
            },
          ],
        },
      ],
    },
    include: { products: { select: { productId: true } }, categories: { select: { categoryId: true } } },
  });
  return rows
    .filter((d) => d.usageLimit == null || d.usedCount < d.usageLimit)
    .map((d) => ({
      id: d.id,
      name: d.name,
      valueType: d.valueType,
      value: d.valueType === "FIXED" ? toCents(d.value) : Number(d.value.toString()),
      scope: d.scope,
      productIds: d.products.map((p) => p.productId),
      categoryIds: d.categories.map((c) => c.categoryId),
      buyQuantity: d.buyQuantity,
      getQuantity: d.getQuantity,
      minSubtotal: d.minSubtotal == null ? null : toCents(d.minSubtotal),
      maxDiscount: d.maxDiscount == null ? null : toCents(d.maxDiscount),
      customerEligibility: d.customerEligibility,
      priority: d.priority,
    }));
}

export interface CouponCustomer {
  userId: string | null;
  email: string | null;
}

export async function customerOrderCount(customer: CouponCustomer, client: Tx | typeof db = db): Promise<number> {
  const or = [
    ...(customer.userId ? [{ userId: customer.userId }] : []),
    ...(customer.email ? [{ email: customer.email.toLowerCase() }] : []),
  ];
  if (or.length === 0) return 0;
  return client.order.count({ where: { OR: or, paymentStatus: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] } } });
}

export type LoadedCoupon =
  | { ok: true; id: string; rule: CouponRule }
  | { ok: false; error: CouponValidationError };

/** Loads a coupon and validates everything that does not depend on cart contents. */
export async function loadCoupon(rawCode: string, customer: CouponCustomer, client: Tx | typeof db = db, now = new Date()): Promise<LoadedCoupon> {
  const code = normalizeCode(rawCode);
  if (!code) return { ok: false, error: "NOT_FOUND" };
  const coupon = await client.coupon.findUnique({
    where: { code },
    include: {
      products: { select: { productId: true } },
      categories: { select: { categoryId: true } },
    },
  });
  if (!coupon || coupon.deletedAt) return { ok: false, error: "NOT_FOUND" };

  const usageOr = [
    ...(customer.userId ? [{ userId: customer.userId }] : []),
    ...(customer.email ? [{ email: customer.email.toLowerCase() }] : []),
  ];
  const [priorUses, priorOrders, allow] = await Promise.all([
    usageOr.length
      ? client.couponUsage.count({
          where: { couponId: coupon.id, OR: usageOr, order: { paymentStatus: { notIn: ["FAILED", "CANCELLED"] } } },
        })
      : Promise.resolve(0),
    coupon.firstOrderOnly ? customerOrderCount(customer, client) : Promise.resolve(0),
    coupon.restrictedToCustomers && customer.userId
      ? client.couponCustomer.findUnique({ where: { couponId_userId: { couponId: coupon.id, userId: customer.userId } } })
      : Promise.resolve(null),
  ]);

  const error = checkCouponRules(
    coupon,
    { userId: customer.userId, email: customer.email, priorUses, priorOrders, onAllowList: Boolean(allow) },
    now,
  );
  if (error) return { ok: false, error };

  return {
    ok: true,
    id: coupon.id,
    rule: {
      code: coupon.code,
      type: coupon.type,
      value: coupon.type === "FIXED" ? toCents(coupon.value) : Number(coupon.value.toString()),
      scope: coupon.scope,
      productIds: coupon.products.map((p) => p.productId),
      categoryIds: coupon.categories.map((c) => c.categoryId),
      minSubtotal: coupon.minSubtotal == null ? null : toCents(coupon.minSubtotal),
      maxDiscount: coupon.maxDiscount == null ? null : toCents(coupon.maxDiscount),
      combinesWithDiscounts: coupon.combinesWithDiscounts,
    },
  };
}
