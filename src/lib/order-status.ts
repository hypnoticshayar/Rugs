/** Pure order-status rules shared by the admin UI, server actions and tests. */
import type { OrderStatus, PaymentStatus } from "@/generated/prisma/enums";

export const FULFILLMENT_STATUSES: OrderStatus[] = [
  "PAYMENT_CONFIRMED",
  "PROCESSING",
  "IN_PRODUCTION",
  "QUALITY_INSPECTION",
  "READY_FOR_DISPATCH",
  "SHIPPED",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export const TERMINAL_STATUSES: OrderStatus[] = ["CANCELLED", "REFUNDED", "RETURNED"];

/** Statuses an admin may pick manually (REFUNDED/PENDING_PAYMENT are set by the system). */
export const MANUAL_STATUSES: OrderStatus[] = [
  ...FULFILLMENT_STATUSES,
  "ON_HOLD",
  "CANCELLED",
  "RETURN_REQUESTED",
  "RETURNED",
];

/** Statuses that trigger a customer email by default. */
export const NOTIFY_STATUSES: OrderStatus[] = [
  "IN_PRODUCTION",
  "QUALITY_INSPECTION",
  "READY_FOR_DISPATCH",
  "SHIPPED",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "ON_HOLD",
  "CANCELLED",
  "RETURN_REQUESTED",
  "RETURNED",
];

export function isPaid(paymentStatus: PaymentStatus): boolean {
  return paymentStatus === "PAID" || paymentStatus === "PARTIALLY_REFUNDED";
}

export type TransitionError = "SAME_STATUS" | "TERMINAL" | "NOT_PAID" | "SYSTEM_ONLY" | "NOT_SHIPPED";

export function checkTransition(
  current: OrderStatus,
  next: OrderStatus,
  paymentStatus: PaymentStatus,
): TransitionError | null {
  if (current === next) return "SAME_STATUS";
  if (!MANUAL_STATUSES.includes(next)) return "SYSTEM_ONLY";
  if (current === "RETURNED" && next === "RETURN_REQUESTED") return "TERMINAL";
  if (TERMINAL_STATUSES.includes(current)) return "TERMINAL";
  if (!isPaid(paymentStatus) && next !== "CANCELLED" && next !== "ON_HOLD") return "NOT_PAID";
  if ((next === "RETURN_REQUESTED" || next === "RETURNED") && !["SHIPPED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "RETURN_REQUESTED"].includes(current))
    return "NOT_SHIPPED";
  return null;
}

export const TRANSITION_MESSAGES: Record<TransitionError, string> = {
  SAME_STATUS: "The order already has this status.",
  TERMINAL: "This order is closed and its status can no longer be changed.",
  NOT_PAID: "This order has not been paid. Only 'On Hold' or 'Cancelled' are allowed.",
  SYSTEM_ONLY: "This status is set automatically by the system.",
  NOT_SHIPPED: "Returns can only be recorded for orders that have shipped.",
};
