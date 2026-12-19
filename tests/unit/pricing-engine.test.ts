import { describe, expect, it } from "vitest";
import { bxgySaving, calculatePricing, salePercent, type AutoDiscount, type CouponRule, type PricingLine } from "@/lib/pricing/engine";

const line = (key: string, unitPrice: number, quantity = 1, extra: Partial<PricingLine> = {}): PricingLine => ({
  key, productId: `p-${key}`, variantId: `v-${key}`, categoryIds: ["cat-a"], unitPrice, quantity, ...extra,
});
const discount = (d: Partial<AutoDiscount> & Pick<AutoDiscount, "id" | "valueType" | "value">): AutoDiscount => ({
  name: d.id, scope: "STOREWIDE", productIds: [], categoryIds: [], customerEligibility: "ALL", priority: 0, ...d,
});
const coupon = (c: Partial<CouponRule> & Pick<CouponRule, "type" | "value">): CouponRule => ({
  code: "TEST", scope: "STOREWIDE", productIds: [], categoryIds: [], combinesWithDiscounts: false, ...c,
});
const guest = { isRegistered: false, isFirstOrder: true };

describe("calculatePricing", () => {
  it("applies only the best automatic discount per line", () => {
    const r = calculatePricing({
      lines: [line("a", 10000)],
      discounts: [discount({ id: "d10", valueType: "PERCENTAGE", value: 10 }), discount({ id: "d25", valueType: "PERCENTAGE", value: 25 }), discount({ id: "f5", valueType: "FIXED", value: 500 })],
      customer: guest,
    });
    expect(r.autoDiscountTotal).toBe(2500);
    expect(r.lines[0].appliedDiscountId).toBe("d25");
    expect(r.appliedDiscounts).toHaveLength(1);
    expect(r.total).toBe(7500);
  });

  it("respects product/category scope and customer eligibility", () => {
    const r = calculatePricing({
      lines: [line("a", 10000), line("b", 10000, 1, { categoryIds: ["cat-b"] })],
      discounts: [
        discount({ id: "cat", valueType: "PERCENTAGE", value: 20, scope: "CATEGORIES", categoryIds: ["cat-b"] }),
        discount({ id: "members", valueType: "PERCENTAGE", value: 50, customerEligibility: "REGISTERED" }),
      ],
      customer: guest,
    });
    expect(r.lines[0].autoDiscount).toBe(0);
    expect(r.lines[1].autoDiscount).toBe(2000);
  });

  it("caps a discount at its maximum across lines", () => {
    const r = calculatePricing({
      lines: [line("a", 10000), line("b", 30000)],
      discounts: [discount({ id: "d", valueType: "PERCENTAGE", value: 50, maxDiscount: 4000 })],
      customer: guest,
    });
    expect(r.autoDiscountTotal).toBe(4000);
    expect(r.lines[0].autoDiscount + r.lines[1].autoDiscount).toBe(4000);
  });

  it("ignores discounts whose minimum subtotal is not met", () => {
    const r = calculatePricing({ lines: [line("a", 5000)], discounts: [discount({ id: "d", valueType: "PERCENTAGE", value: 10, minSubtotal: 10000 })], customer: guest });
    expect(r.discountTotal).toBe(0);
  });

  it("applies buy-X-get-Y only to lines without another discount, on the cheapest units", () => {
    expect(bxgySaving([300, 100, 200], 1, 1, 100)).toBe(200);
    const r = calculatePricing({
      lines: [line("a", 10000, 2), line("b", 5000, 1, { productId: "sale" })],
      discounts: [
        discount({ id: "bogo", valueType: "BUY_X_GET_Y", value: 100, buyQuantity: 1, getQuantity: 1 }),
        discount({ id: "sale", valueType: "PERCENTAGE", value: 10, scope: "PRODUCTS", productIds: ["sale"] }),
      ],
      customer: guest,
    });
    expect(r.lines.find((l) => l.key === "b")!.appliedDiscountId).toBe("sale");
    expect(r.lines.find((l) => l.key === "a")!.autoDiscount).toBe(10000);
  });

  it("excludes already-discounted lines from a non-combinable coupon", () => {
    const r = calculatePricing({
      lines: [line("a", 10000, 1, { productId: "sale" }), line("b", 10000)],
      discounts: [discount({ id: "sale", valueType: "PERCENTAGE", value: 20, scope: "PRODUCTS", productIds: ["sale"] })],
      coupon: coupon({ type: "PERCENTAGE", value: 10 }),
      customer: guest,
    });
    expect(r.lines.find((l) => l.key === "a")!.couponDiscount).toBe(0);
    expect(r.lines.find((l) => l.key === "b")!.couponDiscount).toBe(1000);
    expect(r.couponDiscount).toBe(1000);
  });

  it("reports an error when a non-combinable coupon has no eligible lines", () => {
    const r = calculatePricing({
      lines: [line("a", 10000)],
      discounts: [discount({ id: "all", valueType: "PERCENTAGE", value: 20 })],
      coupon: coupon({ type: "PERCENTAGE", value: 10 }),
      customer: guest,
    });
    expect(r.couponError).toBe("NO_ELIGIBLE_ITEMS_WITH_DISCOUNTS");
    expect(r.coupon).toBeNull();
    expect(r.couponDiscount).toBe(0);
  });

  it("stacks a combinable coupon on the discounted price", () => {
    const r = calculatePricing({
      lines: [line("a", 10000)],
      discounts: [discount({ id: "all", valueType: "PERCENTAGE", value: 20 })],
      coupon: coupon({ type: "PERCENTAGE", value: 10, combinesWithDiscounts: true }),
      customer: guest,
    });
    expect(r.couponDiscount).toBe(800);
    expect(r.total).toBe(7200);
  });

  it("never discounts below zero with fixed coupons", () => {
    const r = calculatePricing({ lines: [line("a", 1000)], discounts: [], coupon: coupon({ type: "FIXED", value: 5000 }), customer: guest });
    expect(r.couponDiscount).toBe(1000);
    expect(r.total).toBe(0);
  });

  it("enforces a coupon minimum subtotal after automatic discounts", () => {
    const r = calculatePricing({ lines: [line("a", 9000)], discounts: [], coupon: coupon({ type: "PERCENTAGE", value: 10, minSubtotal: 10000 }), customer: guest });
    expect(r.couponError).toBe("MIN_SUBTOTAL_NOT_MET");
  });

  it("zeroes shipping for a free-shipping coupon", () => {
    const r = calculatePricing({ lines: [line("a", 10000)], discounts: [], coupon: coupon({ type: "FREE_SHIPPING", value: 0 }), customer: guest, shipping: 4500 });
    expect(r.shipping).toBe(0);
    expect(r.shippingDiscount).toBe(4500);
    expect(r.total).toBe(10000);
  });

  it("adds exclusive tax on merchandise plus shipping", () => {
    const r = calculatePricing({ lines: [line("a", 10000)], discounts: [], customer: guest, shipping: 2000, tax: { rate: 10, inclusive: false } });
    expect(r.tax).toBe(1200);
    expect(r.total).toBe(13200);
  });

  it("extracts inclusive tax without changing the total", () => {
    const r = calculatePricing({ lines: [line("a", 11000)], discounts: [], customer: guest, shipping: 0, tax: { rate: 10, inclusive: true } });
    expect(r.tax).toBe(1000);
    expect(r.total).toBe(11000);
  });

  it("is deterministic for the same input", () => {
    const input = { lines: [line("a", 12345, 3), line("b", 999, 2)], discounts: [discount({ id: "x", valueType: "PERCENTAGE" as const, value: 15 })], customer: guest, shipping: 1234 };
    expect(calculatePricing(input)).toEqual(calculatePricing(input));
  });

  it("computes the sale badge percentage", () => {
    expect(salePercent(7500, 10000)).toBe(25);
    expect(salePercent(10000, 9000)).toBe(0);
    expect(salePercent(10000, null)).toBe(0);
  });
});
