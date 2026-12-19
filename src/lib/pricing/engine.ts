/**
 * Deterministic, server-side pricing engine. Pure functions only — no DB access —
 * so the exact same calculation runs for the cart, checkout and tests.
 *
 * Stacking rules (documented in README):
 *  1. Sale pricing (variant price vs compare-at price) is the baseline unit price.
 *  2. At most ONE automatic discount applies to each cart line: the one giving the
 *     largest saving (ties → higher priority, then lower id). Buy-X-get-Y discounts
 *     only consider lines that received no other automatic discount.
 *  3. At most ONE coupon per order. A coupon applies to eligible lines after automatic
 *     discounts. If the coupon does not combine with discounts, lines that already
 *     received an automatic discount are excluded from it.
 *  4. Free-shipping coupons zero the shipping charge.
 *  5. Tax is computed on (merchandise after discounts + shipping) at the zone's rate.
 * All amounts are integer cents in the store's base currency.
 */
import { allocate, percentOf, sum } from "@/lib/money";

export type DiscountValueType = "PERCENTAGE" | "FIXED" | "BUY_X_GET_Y";
export type Scope = "STOREWIDE" | "PRODUCTS" | "CATEGORIES";
export type Eligibility = "ALL" | "REGISTERED" | "FIRST_ORDER";
export type CouponKind = "PERCENTAGE" | "FIXED" | "FREE_SHIPPING";

export interface PricingLine {
  key: string;
  productId: string;
  variantId: string;
  categoryIds: string[];
  unitPrice: number; // cents
  compareAtPrice?: number | null;
  quantity: number;
}

export interface AutoDiscount {
  id: string;
  name: string;
  valueType: DiscountValueType;
  /** percent (0-100) for PERCENTAGE & BUY_X_GET_Y; cents per unit for FIXED */
  value: number;
  scope: Scope;
  productIds: string[];
  categoryIds: string[];
  buyQuantity?: number | null;
  getQuantity?: number | null;
  minSubtotal?: number | null;
  maxDiscount?: number | null;
  customerEligibility: Eligibility;
  priority: number;
}

export interface CouponRule {
  code: string;
  type: CouponKind;
  /** percent for PERCENTAGE; cents for FIXED */
  value: number;
  scope: Scope;
  productIds: string[];
  categoryIds: string[];
  minSubtotal?: number | null;
  maxDiscount?: number | null;
  combinesWithDiscounts: boolean;
}

export interface CustomerContext {
  isRegistered: boolean;
  isFirstOrder: boolean;
}

export interface TaxContext {
  rate: number; // percent
  inclusive: boolean;
}

export interface PricingInput {
  lines: PricingLine[];
  discounts: AutoDiscount[];
  coupon?: CouponRule | null;
  customer: CustomerContext;
  shipping?: number | null; // cents, null when not yet selected
  tax?: TaxContext | null;
}

export interface PricedLine extends PricingLine {
  lineSubtotal: number;
  autoDiscount: number;
  couponDiscount: number;
  discountTotal: number;
  lineTotal: number;
  appliedDiscountId: string | null;
}

export type CouponError =
  | "MIN_SUBTOTAL_NOT_MET"
  | "NOT_APPLICABLE"
  | "NO_ELIGIBLE_ITEMS_WITH_DISCOUNTS";

export interface PricingResult {
  lines: PricedLine[];
  subtotal: number;
  autoDiscountTotal: number;
  couponDiscount: number;
  discountTotal: number;
  shipping: number;
  shippingDiscount: number;
  tax: number;
  total: number;
  appliedDiscounts: { id: string; name: string; amount: number }[];
  coupon: { code: string; amount: number; freeShipping: boolean } | null;
  couponError: CouponError | null;
}

function inScope(
  rule: { scope: Scope; productIds: string[]; categoryIds: string[] },
  line: PricingLine,
): boolean {
  if (rule.scope === "STOREWIDE") return true;
  if (rule.scope === "PRODUCTS") return rule.productIds.includes(line.productId);
  return line.categoryIds.some((c) => rule.categoryIds.includes(c));
}

function customerEligible(d: AutoDiscount, c: CustomerContext): boolean {
  if (d.customerEligibility === "REGISTERED") return c.isRegistered;
  if (d.customerEligibility === "FIRST_ORDER") return c.isRegistered && c.isFirstOrder;
  return true;
}

function lineSavingFor(d: AutoDiscount, line: PricingLine): number {
  const amount = line.unitPrice * line.quantity;
  if (d.valueType === "PERCENTAGE") return Math.min(amount, percentOf(amount, d.value));
  if (d.valueType === "FIXED") return Math.min(amount, Math.round(d.value) * line.quantity);
  return 0;
}

function better(a: { saving: number; d: AutoDiscount }, b: { saving: number; d: AutoDiscount }) {
  if (a.saving !== b.saving) return a.saving > b.saving;
  if (a.d.priority !== b.d.priority) return a.d.priority > b.d.priority;
  return a.d.id < b.d.id;
}

/** Saving from a buy-X-get-Y rule over the given units (cents per unit). */
export function bxgySaving(unitPrices: number[], buy: number, get: number, percent: number): number {
  if (buy <= 0 || get <= 0 || percent <= 0) return 0;
  const sorted = [...unitPrices].sort((a, b) => b - a);
  const group = buy + get;
  let saving = 0;
  for (let start = 0; start + group <= sorted.length; start += group) {
    for (let j = start + buy; j < start + group; j++) saving += percentOf(sorted[j], Math.min(100, percent));
  }
  return saving;
}

export function calculatePricing(input: PricingInput): PricingResult {
  const lines = input.lines.filter((l) => l.quantity > 0);
  const subtotal = sum(lines.map((l) => l.unitPrice * l.quantity));
  const eligibleDiscounts = input.discounts.filter(
    (d) => customerEligible(d, input.customer) && (d.minSubtotal == null || subtotal >= d.minSubtotal),
  );

  // ── 1. Per-line automatic discounts (percentage / fixed) ──
  const perLine = new Map<string, { d: AutoDiscount; saving: number }>();
  for (const line of lines) {
    let best: { d: AutoDiscount; saving: number } | null = null;
    for (const d of eligibleDiscounts) {
      if (d.valueType === "BUY_X_GET_Y" || !inScope(d, line)) continue;
      const saving = lineSavingFor(d, line);
      if (saving <= 0) continue;
      const candidate = { d, saving };
      if (!best || better(candidate, best)) best = candidate;
    }
    if (best) perLine.set(line.key, best);
  }

  // Enforce each discount's maxDiscount cap across lines.
  const autoByLine = new Map<string, { id: string; amount: number }>();
  const byDiscount = new Map<string, { d: AutoDiscount; keys: string[]; savings: number[] }>();
  for (const [key, { d, saving }] of perLine) {
    const entry = byDiscount.get(d.id) ?? { d, keys: [], savings: [] };
    entry.keys.push(key);
    entry.savings.push(saving);
    byDiscount.set(d.id, entry);
  }
  for (const { d, keys, savings } of byDiscount.values()) {
    const total = sum(savings);
    const capped = d.maxDiscount != null && total > d.maxDiscount ? allocate(d.maxDiscount, savings) : savings;
    keys.forEach((k, i) => autoByLine.set(k, { id: d.id, amount: capped[i] }));
  }

  // ── 2. Buy X get Y over lines without another automatic discount ──
  const freeLines = lines.filter((l) => !autoByLine.has(l.key));
  let bestBxgy: { d: AutoDiscount; saving: number; keys: string[]; weights: number[] } | null = null;
  for (const d of eligibleDiscounts) {
    if (d.valueType !== "BUY_X_GET_Y") continue;
    const scoped = freeLines.filter((l) => inScope(d, l));
    const units = scoped.flatMap((l) => Array.from({ length: l.quantity }, () => l.unitPrice));
    let saving = bxgySaving(units, d.buyQuantity ?? 0, d.getQuantity ?? 0, d.value);
    if (d.maxDiscount != null) saving = Math.min(saving, d.maxDiscount);
    if (saving <= 0) continue;
    const candidate = {
      d,
      saving,
      keys: scoped.map((l) => l.key),
      weights: scoped.map((l) => l.unitPrice * l.quantity),
    };
    if (!bestBxgy || better(candidate, bestBxgy)) bestBxgy = candidate;
  }
  if (bestBxgy) {
    const parts = allocate(bestBxgy.saving, bestBxgy.weights);
    bestBxgy.keys.forEach((k, i) => {
      if (parts[i] > 0) autoByLine.set(k, { id: bestBxgy!.d.id, amount: parts[i] });
    });
  }

  const autoDiscountTotal = sum([...autoByLine.values()].map((v) => v.amount));

  // ── 3. Coupon ──
  let couponDiscount = 0;
  let couponError: CouponError | null = null;
  const couponByLine = new Map<string, number>();
  let freeShipping = false;
  const coupon = input.coupon ?? null;
  if (coupon) {
    const afterAuto = subtotal - autoDiscountTotal;
    const scoped = lines.filter((l) => inScope(coupon, l));
    const eligible = scoped.filter((l) => coupon.combinesWithDiscounts || !autoByLine.has(l.key));
    if (coupon.minSubtotal != null && afterAuto < coupon.minSubtotal) {
      couponError = "MIN_SUBTOTAL_NOT_MET";
    } else if (scoped.length === 0) {
      couponError = "NOT_APPLICABLE";
    } else if (coupon.type !== "FREE_SHIPPING" && eligible.length === 0) {
      couponError = "NO_ELIGIBLE_ITEMS_WITH_DISCOUNTS";
    } else if (coupon.type === "FREE_SHIPPING") {
      freeShipping = true;
    } else {
      const bases = eligible.map((l) => l.unitPrice * l.quantity - (autoByLine.get(l.key)?.amount ?? 0));
      const base = sum(bases);
      let amount = coupon.type === "PERCENTAGE" ? percentOf(base, Math.min(100, coupon.value)) : Math.round(coupon.value);
      amount = Math.min(amount, base);
      if (coupon.maxDiscount != null) amount = Math.min(amount, coupon.maxDiscount);
      couponDiscount = amount;
      allocate(amount, bases).forEach((part, i) => couponByLine.set(eligible[i].key, part));
    }
  }

  const priced: PricedLine[] = lines.map((l) => {
    const lineSubtotal = l.unitPrice * l.quantity;
    const auto = autoByLine.get(l.key);
    const autoDiscount = auto?.amount ?? 0;
    const cpn = couponByLine.get(l.key) ?? 0;
    return {
      ...l,
      lineSubtotal,
      autoDiscount,
      couponDiscount: cpn,
      discountTotal: autoDiscount + cpn,
      lineTotal: lineSubtotal - autoDiscount - cpn,
      appliedDiscountId: auto?.id ?? null,
    };
  });

  const discountTotal = autoDiscountTotal + couponDiscount;
  const merchandise = subtotal - discountTotal;
  const rawShipping = input.shipping ?? 0;
  const shippingDiscount = freeShipping ? rawShipping : 0;
  const shipping = rawShipping - shippingDiscount;

  let tax = 0;
  let total = merchandise + shipping;
  if (input.tax && input.tax.rate > 0) {
    const taxable = merchandise + shipping;
    if (input.tax.inclusive) {
      tax = taxable - Math.round(taxable / (1 + input.tax.rate / 100));
    } else {
      tax = percentOf(taxable, input.tax.rate);
      total = taxable + tax;
    }
  }

  const appliedMap = new Map<string, { id: string; name: string; amount: number }>();
  for (const { id, amount } of autoByLine.values()) {
    const d = input.discounts.find((x) => x.id === id)!;
    const entry = appliedMap.get(id) ?? { id, name: d.name, amount: 0 };
    entry.amount += amount;
    appliedMap.set(id, entry);
  }

  return {
    lines: priced,
    subtotal,
    autoDiscountTotal,
    couponDiscount,
    discountTotal,
    shipping,
    shippingDiscount,
    tax,
    total,
    appliedDiscounts: [...appliedMap.values()],
    coupon: coupon && !couponError ? { code: coupon.code, amount: couponDiscount, freeShipping } : null,
    couponError,
  };
}

/** Sale badge percentage from a compare-at price. */
export function salePercent(price: number, compareAt?: number | null): number {
  if (!compareAt || compareAt <= price) return 0;
  return Math.round(((compareAt - price) / compareAt) * 100);
}
