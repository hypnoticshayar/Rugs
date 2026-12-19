/** Pure coupon eligibility rules (dates, limits, customer restrictions). */

export type CouponValidationError =
  | "NOT_FOUND"
  | "INACTIVE"
  | "NOT_STARTED"
  | "EXPIRED"
  | "EXHAUSTED"
  | "CUSTOMER_LIMIT_REACHED"
  | "LOGIN_REQUIRED"
  | "FIRST_ORDER_ONLY"
  | "NOT_ELIGIBLE_CUSTOMER"
  | "MIN_SUBTOTAL_NOT_MET"
  | "NOT_APPLICABLE"
  | "NO_ELIGIBLE_ITEMS_WITH_DISCOUNTS";

export const COUPON_ERROR_MESSAGES: Record<CouponValidationError, string> = {
  NOT_FOUND: "This coupon code is not valid.",
  INACTIVE: "This coupon is no longer active.",
  NOT_STARTED: "This coupon is not active yet.",
  EXPIRED: "This coupon has expired.",
  EXHAUSTED: "This coupon has reached its usage limit.",
  CUSTOMER_LIMIT_REACHED: "You have already used this coupon the maximum number of times.",
  LOGIN_REQUIRED: "Please sign in to use this coupon.",
  FIRST_ORDER_ONLY: "This coupon is only valid on your first order.",
  NOT_ELIGIBLE_CUSTOMER: "This coupon is not available for your account.",
  MIN_SUBTOTAL_NOT_MET: "Your order does not meet this coupon's minimum spend.",
  NOT_APPLICABLE: "This coupon does not apply to the items in your cart.",
  NO_ELIGIBLE_ITEMS_WITH_DISCOUNTS: "This coupon cannot be combined with sale discounts already applied to your items.",
};

export interface CouponState {
  active: boolean;
  deletedAt: Date | null;
  startsAt: Date | null;
  endsAt: Date | null;
  usageLimit: number | null;
  usedCount: number;
  perCustomerLimit: number | null;
  firstOrderOnly: boolean;
  restrictedToCustomers: boolean;
}

export interface CouponCustomerState {
  userId: string | null;
  email: string | null;
  /** Prior uses of this coupon by this customer (matched by user id or email). */
  priorUses: number;
  /** Prior paid orders by this customer. */
  priorOrders: number;
  /** Whether the customer is on the coupon's allow-list. */
  onAllowList: boolean;
}

export function checkCouponRules(
  coupon: CouponState | null,
  customer: CouponCustomerState,
  now = new Date(),
): CouponValidationError | null {
  if (!coupon || coupon.deletedAt) return "NOT_FOUND";
  if (!coupon.active) return "INACTIVE";
  if (coupon.startsAt && now < coupon.startsAt) return "NOT_STARTED";
  if (coupon.endsAt && now > coupon.endsAt) return "EXPIRED";
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) return "EXHAUSTED";
  if (coupon.restrictedToCustomers) {
    if (!customer.userId) return "LOGIN_REQUIRED";
    if (!customer.onAllowList) return "NOT_ELIGIBLE_CUSTOMER";
  }
  if (coupon.firstOrderOnly && customer.priorOrders > 0) return "FIRST_ORDER_ONLY";
  if (coupon.perCustomerLimit != null && customer.priorUses >= coupon.perCustomerLimit) return "CUSTOMER_LIMIT_REACHED";
  return null;
}

export function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}
