import "server-only";
import { db } from "@/lib/db";
import { toCents } from "@/lib/money";
import type { Prisma } from "@/generated/prisma/client";

export const RANGE_LABELS = {
  today: "Today",
  yesterday: "Yesterday",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  month: "This month",
  "last-month": "Last month",
  year: "This year",
  custom: "Custom range",
} as const;
export type RangeKey = keyof typeof RANGE_LABELS;

export interface DateRange {
  key: RangeKey;
  from: Date;
  to: Date; // exclusive
  label: string;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export function parseRange(sp: Record<string, string | string[] | undefined>, fallback: RangeKey = "30d", now = new Date()): DateRange {
  const key = (typeof sp.range === "string" && sp.range in RANGE_LABELS ? sp.range : fallback) as RangeKey;
  const today = startOfDay(now);
  const tomorrow = new Date(today.getTime() + 86400_000);
  let from = today;
  let to = tomorrow;
  switch (key) {
    case "yesterday":
      from = new Date(today.getTime() - 86400_000);
      to = today;
      break;
    case "7d":
      from = new Date(today.getTime() - 6 * 86400_000);
      break;
    case "30d":
      from = new Date(today.getTime() - 29 * 86400_000);
      break;
    case "month":
      from = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case "last-month":
      from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      to = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case "year":
      from = new Date(now.getFullYear(), 0, 1);
      break;
    case "custom": {
      const f = typeof sp.from === "string" ? new Date(sp.from) : null;
      const t = typeof sp.to === "string" ? new Date(sp.to) : null;
      if (f && !isNaN(f.getTime())) from = startOfDay(f);
      if (t && !isNaN(t.getTime())) to = new Date(startOfDay(t).getTime() + 86400_000);
      if (to <= from) to = new Date(from.getTime() + 86400_000);
      break;
    }
  }
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const label = key === "custom" ? `${fmt(from)} → ${fmt(new Date(to.getTime() - 1))}` : RANGE_LABELS[key];
  return { key, from, to, label };
}

/** Orders that count as sales: payment captured (including those later refunded). */
export const SALE_STATUSES = ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] as const;

export function salesWhere(range: Pick<DateRange, "from" | "to">): Prisma.OrderWhereInput {
  return { paymentStatus: { in: [...SALE_STATUSES] }, paidAt: { gte: range.from, lt: range.to } };
}

export interface SalesSummary {
  orders: number;
  gross: number; // merchandise before discounts (base cents)
  discounts: number;
  shipping: number;
  tax: number;
  refunds: number;
  net: number; // gross − discounts − refunds (merchandise, excl. shipping & tax)
  totalCollected: number; // order totals charged
  aov: number;
}

export async function salesSummary(range: Pick<DateRange, "from" | "to">): Promise<SalesSummary> {
  const agg = await db.order.aggregate({
    where: salesWhere(range),
    _count: true,
    _sum: { subtotalBase: true, discountTotalBase: true, shippingTotalBase: true, taxTotalBase: true, refundedTotalBase: true, totalBase: true, },
  });
  const s = agg._sum;
  const gross = toCents(s.subtotalBase ?? 0);
  const discounts = toCents(s.discountTotalBase ?? 0);
  const refunds = toCents(s.refundedTotalBase ?? 0);
  const totalCollected = toCents(s.totalBase ?? 0);
  return {
    orders: agg._count,
    gross,
    discounts,
    shipping: toCents(s.shippingTotalBase ?? 0),
    tax: toCents(s.taxTotalBase ?? 0),
    refunds,
    net: gross - discounts - refunds,
    totalCollected,
    aov: agg._count ? Math.round(totalCollected / agg._count) : 0,
  };
}

export async function salesOverTime(range: Pick<DateRange, "from" | "to">) {
  const orders = await db.order.findMany({ where: salesWhere(range), select: { paidAt: true, totalBase: true, refundedTotalBase: true } });
  const days = Math.ceil((range.to.getTime() - range.from.getTime()) / 86400_000);
  const byMonth = days > 92;
  const key = (d: Date) => (byMonth ? d.toISOString().slice(0, 7) : d.toISOString().slice(0, 10));
  const buckets = new Map<string, { revenue: number; orders: number }>();
  for (let t = range.from.getTime(); t < range.to.getTime(); t += 86400_000) {
    const k = key(new Date(t));
    if (!buckets.has(k)) buckets.set(k, { revenue: 0, orders: 0 });
  }
  for (const o of orders) {
    const b = buckets.get(key(o.paidAt!)) ?? { revenue: 0, orders: 0 };
    b.revenue += toCents(o.totalBase) - toCents(o.refundedTotalBase);
    b.orders += 1;
    buckets.set(key(o.paidAt!), b);
  }
  return [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, revenue: v.revenue / 100, orders: v.orders }));
}

export async function revenueByCountry(range: Pick<DateRange, "from" | "to">) {
  const rows = await db.order.groupBy({ by: ["shippingCountry"], where: salesWhere(range), _sum: { totalBase: true }, _count: true });
  return rows
    .map((r) => ({ country: r.shippingCountry, revenue: toCents(r._sum.totalBase ?? 0), orders: r._count }))
    .sort((a, b) => b.revenue - a.revenue);
}

export async function productPerformance(range: Pick<DateRange, "from" | "to">, take = 10) {
  const rows = await db.orderItem.groupBy({
    by: ["productName"],
    where: { order: salesWhere(range) },
    _sum: { quantity: true, lineTotalBase: true },
    orderBy: { _sum: { lineTotalBase: "desc" } },
    take,
  });
  return rows.map((r) => ({ name: r.productName, units: r._sum.quantity ?? 0, revenue: toCents(r._sum.lineTotalBase ?? 0) }));
}

export async function categoryPerformance(range: Pick<DateRange, "from" | "to">) {
  const items = await db.orderItem.findMany({ where: { order: salesWhere(range) }, select: { categoryIds: true, lineTotalBase: true, quantity: true } });
  const cats = await db.category.findMany({ select: { id: true, name: true } });
  const names = new Map(cats.map((c) => [c.id, c.name]));
  const totals = new Map<string, { revenue: number; units: number }>();
  for (const i of items) {
    // Attribute each line to its primary (first) category to avoid double counting.
    const name = names.get(i.categoryIds[0] ?? "") ?? "Uncategorised";
    const t = totals.get(name) ?? { revenue: 0, units: 0 };
    t.revenue += toCents(i.lineTotalBase);
    t.units += i.quantity;
    totals.set(name, t);
  }
  return [...totals.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.revenue - a.revenue);
}

export async function couponPerformance(range: Pick<DateRange, "from" | "to">) {
  const usages = await db.couponUsage.findMany({
    where: { order: salesWhere(range) },
    include: { coupon: { select: { code: true } }, order: { select: { totalBase: true } } },
  });
  const m = new Map<string, { uses: number; discount: number; revenue: number }>();
  for (const u of usages) {
    const e = m.get(u.coupon.code) ?? { uses: 0, discount: 0, revenue: 0 };
    e.uses += 1;
    e.discount += toCents(u.discountAmount);
    e.revenue += toCents(u.order.totalBase);
    m.set(u.coupon.code, e);
  }
  return [...m.entries()].map(([code, v]) => ({ code, ...v })).sort((a, b) => b.revenue - a.revenue);
}

export async function discountPerformance(range: Pick<DateRange, "from" | "to">) {
  const orders = await db.order.findMany({ where: salesWhere(range), select: { appliedDiscounts: true, totalBase: true } });
  const m = new Map<string, { orders: number; discount: number; revenue: number }>();
  for (const o of orders) {
    for (const d of (o.appliedDiscounts as { name: string; amount: string }[]) ?? []) {
      const e = m.get(d.name) ?? { orders: 0, discount: 0, revenue: 0 };
      e.orders += 1;
      e.discount += toCents(d.amount);
      e.revenue += toCents(o.totalBase);
      m.set(d.name, e);
    }
  }
  return [...m.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.revenue - a.revenue);
}

export async function customerStats(range: Pick<DateRange, "from" | "to">) {
  const [total, newCustomers, buyers] = await Promise.all([
    db.user.count({ where: { role: "CUSTOMER" } }),
    db.user.count({ where: { role: "CUSTOMER", createdAt: { gte: range.from, lt: range.to } } }),
    db.order.groupBy({ by: ["email"], where: salesWhere(range), _count: true, _sum: { totalBase: true } }),
  ]);
  const repeat = buyers.filter((b) => b._count > 1).length;
  return { total, newCustomers, buyers: buyers.length, repeat };
}
