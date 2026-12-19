import { describe, expect, it } from "vitest";
import { checkCouponRules, normalizeCode, type CouponState } from "@/lib/pricing/coupons";

const now = new Date("2026-06-15T12:00:00Z");
const base: CouponState = { active: true, deletedAt: null, startsAt: null, endsAt: null, usageLimit: null, usedCount: 0, perCustomerLimit: 1, firstOrderOnly: false, restrictedToCustomers: false };
const customer = { userId: "u1", email: "a@b.c", priorUses: 0, priorOrders: 0, onAllowList: false };

describe("checkCouponRules", () => {
  it("accepts a valid coupon", () => expect(checkCouponRules(base, customer, now)).toBeNull());
  it("rejects missing, deleted and inactive coupons", () => {
    expect(checkCouponRules(null, customer, now)).toBe("NOT_FOUND");
    expect(checkCouponRules({ ...base, deletedAt: now }, customer, now)).toBe("NOT_FOUND");
    expect(checkCouponRules({ ...base, active: false }, customer, now)).toBe("INACTIVE");
  });
  it("enforces the validity window", () => {
    expect(checkCouponRules({ ...base, startsAt: new Date("2026-07-01") }, customer, now)).toBe("NOT_STARTED");
    expect(checkCouponRules({ ...base, endsAt: new Date("2026-06-01") }, customer, now)).toBe("EXPIRED");
  });
  it("enforces total and per-customer limits", () => {
    expect(checkCouponRules({ ...base, usageLimit: 5, usedCount: 5 }, customer, now)).toBe("EXHAUSTED");
    expect(checkCouponRules(base, { ...customer, priorUses: 1 }, now)).toBe("CUSTOMER_LIMIT_REACHED");
    expect(checkCouponRules({ ...base, perCustomerLimit: null }, { ...customer, priorUses: 9 }, now)).toBeNull();
  });
  it("enforces first-order and allow-list restrictions", () => {
    expect(checkCouponRules({ ...base, firstOrderOnly: true }, { ...customer, priorOrders: 1 }, now)).toBe("FIRST_ORDER_ONLY");
    expect(checkCouponRules({ ...base, restrictedToCustomers: true }, { ...customer, userId: null }, now)).toBe("LOGIN_REQUIRED");
    expect(checkCouponRules({ ...base, restrictedToCustomers: true }, customer, now)).toBe("NOT_ELIGIBLE_CUSTOMER");
    expect(checkCouponRules({ ...base, restrictedToCustomers: true }, { ...customer, onAllowList: true }, now)).toBeNull();
  });
  it("normalises codes", () => expect(normalizeCode("  welcome 10 ")).toBe("WELCOME10"));
});
