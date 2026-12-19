import "server-only";
import type { Quote } from "@/lib/cart";
import { convertCents, formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";

/** Serialisable, display-ready view of a quote in the chosen currency. */
export function quoteView(quote: Quote, ctx: { code: string; rate: number }) {
  const f = (cents: number) => formatMoney(convertCents(cents, ctx.rate), ctx.code);
  const p = quote.pricing;
  return {
    currency: ctx.code,
    lines: quote.lines.map((l) => ({
      key: l.key,
      cartItemId: l.cartItemId ?? null,
      productId: l.productId,
      title: l.productTitle,
      slug: l.productSlug,
      variantId: l.variantId,
      variantName: l.variantName,
      imageUrl: l.imageUrl,
      quantity: l.quantity,
      unitText: f(l.unitPrice),
      compareText: l.compareAtPrice && l.compareAtPrice > l.unitPrice ? f(l.compareAtPrice) : null,
      subtotalText: f(l.lineSubtotal),
      discountText: l.discount > 0 ? f(l.discount) : null,
      totalText: f(l.lineTotal),
      madeToOrder: l.madeToOrder,
      productionDays: l.productionDays,
      available: l.available,
      issue: l.issue,
    })),
    subtotal: f(p.subtotal),
    discounts: p.appliedDiscounts.map((d) => ({ name: d.name, amount: f(d.amount) })),
    coupon: p.coupon ? { code: p.coupon.code, amount: p.coupon.amount > 0 ? f(p.coupon.amount) : null, freeShipping: p.coupon.freeShipping } : null,
    couponCode: quote.couponCode,
    couponMessage: quote.couponMessage,
    shipping: quote.selectedShipping ? (p.shipping === 0 ? "Free" : f(p.shipping)) : null,
    shippingDiscount: p.shippingDiscount > 0 ? f(p.shippingDiscount) : null,
    shippingOptions: quote.shippingOptions.map((o) => ({
      id: o.methodId,
      name: o.name,
      carrier: o.carrier,
      cost: o.cost === 0 ? "Free" : f(o.cost),
      days: `${o.minTransitDays}–${o.maxTransitDays} business days in transit`,
    })),
    selectedShippingId: quote.selectedShipping?.methodId ?? null,
    tax: p.tax > 0 ? f(p.tax) : null,
    taxLabel: quote.zone?.taxLabel ?? "Tax",
    taxInclusive: quote.zone?.taxInclusive ?? false,
    total: f(p.total),
    totalMinor: convertCents(p.total, ctx.rate),
    dutiesPolicy: quote.zone?.dutiesPolicy ?? null,
    dutiesNote: quote.zone?.dutiesNote ?? null,
    zoneName: quote.zone?.name ?? null,
    country: quote.country,
    estimate: quote.estimate ? `${formatDate(quote.estimate.min, { day: "numeric", month: "short" })} – ${formatDate(quote.estimate.max, { day: "numeric", month: "short", year: "numeric" })}` : null,
    issues: quote.issues,
    itemCount: quote.itemCount,
  };
}

export type QuoteView = ReturnType<typeof quoteView>;
